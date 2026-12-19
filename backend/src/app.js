import express from 'express';
import cors from 'cors';
import multer from 'multer';
import { HttpError, asyncHandler } from './errors.js';
import {
  createAuthMiddleware,
  generateInviteToken,
  getPartyMembership,
  ensureHost,
  ensureMember,
} from './auth.js';
import { buildStorageKey, validateImageUpload } from './storage.js';
import {
  announcementSchema,
  buildRsvpNotification,
  chatMessageSchema,
  foodPrefSchema,
  invitationInputSchema,
  menuItemSchema,
  partyInputSchema,
  routeInputSchema,
  rsvpInputSchema,
  summarizeFoodPreferences,
} from './validation.js';
import { pingDatabase } from './db.js';

function parseOrThrow(schema, payload) {
  const result = schema.safeParse(payload);
  if (!result.success) {
    throw new HttpError(400, 'Validation failed', result.error.flatten().fieldErrors);
  }
  return result.data;
}

export function createApp({ config, db, auth, storage, routing, search }) {
  const app = express();
  const { requireAuth, optionalAuth } = createAuthMiddleware(auth);
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxUploadBytes },
  });

  app.use(
    cors({
      origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '1mb' }));

  // --- Knative Health & Readiness Probes ---
  app.get('/healthz', (_req, res) => {
    res.json({ status: 'ok', service: 'hosting-parties-backend' });
  });

  app.get(
    '/readyz',
    asyncHandler(async (_req, res) => {
      await pingDatabase(db);
      res.json({ status: 'ready' });
    })
  );

  // --- Current User Profile & Notifications ---
  app.get(
    '/api/me',
    requireAuth,
    asyncHandler(async (req, res) => {
      res.json({ user: req.user });
    })
  );

  app.get(
    '/api/notifications',
    requireAuth,
    asyncHandler(async (req, res) => {
      const { rows } = await db.query(
        `SELECT id, party_id, type, title, message, payload, read_at, created_at
         FROM notifications
         WHERE recipient_id = $1
         ORDER BY created_at DESC
         LIMIT 50`,
        [req.user.id]
      );
      res.json({ notifications: rows });
    })
  );

  app.post(
    '/api/notifications/:notificationId/read',
    requireAuth,
    asyncHandler(async (req, res) => {
      const { rows } = await db.query(
        `UPDATE notifications
         SET read_at = COALESCE(read_at, NOW())
         WHERE id = $1 AND recipient_id = $2
         RETURNING id, read_at`,
        [req.params.notificationId, req.user.id]
      );
      if (!rows[0]) throw new HttpError(404, 'Notification not found');
      res.json({ notification: rows[0] });
    })
  );

  // --- Search (PostgreSQL FTS initially; OpenSearch-swappable interface) ---
  app.get(
    '/api/search',
    optionalAuth,
    asyncHandler(async (req, res) => {
      const results = await search.search({
        query: req.query.q || '',
        userId: req.user?.id || null,
      });
      res.json(results);
    })
  );

  // --- Parties CRUD ---
  app.get(
    '/api/parties/public',
    asyncHandler(async (_req, res) => {
      const { rows } = await db.query(
        `SELECT id, title, description, starts_at, ends_at, venue_name, venue_address,
                latitude, longitude, dress_code, created_at
         FROM parties
         WHERE is_public = TRUE
         ORDER BY starts_at ASC
         LIMIT 25`
      );
      res.json({ parties: rows });
    })
  );

  app.get(
    '/api/parties',
    requireAuth,
    asyncHandler(async (req, res) => {
      const { rows } = await db.query(
        `SELECT p.*,
                u.display_name AS host_name,
                CASE WHEN p.host_id = $1 THEN 'host' ELSE pm.role END AS my_role,
                (SELECT COUNT(*)::int FROM rsvps r WHERE r.party_id = p.id AND r.status = 'accepted') AS accepted_count,
                (SELECT COUNT(*)::int FROM invitations i WHERE i.party_id = p.id) AS invitation_count
         FROM parties p
         JOIN users u ON u.id = p.host_id
         LEFT JOIN party_members pm ON pm.party_id = p.id AND pm.user_id = $1
         WHERE p.host_id = $1 OR pm.user_id IS NOT NULL
         ORDER BY p.starts_at ASC`,
        [req.user.id]
      );
      res.json({ parties: rows });
    })
  );

  app.post(
    '/api/parties',
    requireAuth,
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(partyInputSchema, req.body);
      const client = await db.connect();
      try {
        await client.query('BEGIN');
        const { rows } = await client.query(
          `INSERT INTO parties (
             host_id, title, description, starts_at, ends_at,
             venue_name, venue_address, latitude, longitude, is_public, dress_code
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
           RETURNING *`,
          [
            req.user.id,
            input.title,
            input.description,
            input.startsAt,
            input.endsAt || null,
            input.venueName,
            input.venueAddress,
            input.latitude ?? null,
            input.longitude ?? null,
            input.isPublic,
            input.dressCode || null,
          ]
        );
        const party = rows[0];
        await client.query(
          `INSERT INTO party_members (party_id, user_id, role)
           VALUES ($1, $2, 'host')
           ON CONFLICT (party_id, user_id) DO NOTHING`,
          [party.id, req.user.id]
        );
        await client.query('COMMIT');
        await search.indexParty?.(party.id).catch((e) => console.warn('[search sync]', e.message));
        res.status(201).json({ party });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    })
  );

  app.get(
    '/api/parties/:partyId',
    optionalAuth,
    asyncHandler(async (req, res) => {
      const { rows } = await db.query(
        `SELECT p.*, u.display_name AS host_name
         FROM parties p
         JOIN users u ON u.id = p.host_id
         WHERE p.id = $1`,
        [req.params.partyId]
      );
      const party = rows[0];
      if (!party) throw new HttpError(404, 'Party not found');

      let membership = { isHost: false, isMember: false, role: null };
      if (req.user) {
        membership = await getPartyMembership(db, party.id, req.user.id);
      }

      if (!party.is_public && !membership.isMember) {
        throw new HttpError(403, 'You do not have access to this private party');
      }

      res.json({
        party,
        access: {
          isHost: membership.isHost,
          isMember: membership.isMember,
          role: membership.role,
        },
      });
    })
  );

  app.put(
    '/api/parties/:partyId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureHost(membership);
      const input = parseOrThrow(partyInputSchema, req.body);
      const { rows } = await db.query(
        `UPDATE parties
         SET title = $1, description = $2, starts_at = $3, ends_at = $4,
             venue_name = $5, venue_address = $6, latitude = $7, longitude = $8,
             is_public = $9, dress_code = $10, updated_at = NOW()
         WHERE id = $11
         RETURNING *`,
        [
          input.title,
          input.description,
          input.startsAt,
          input.endsAt || null,
          input.venueName,
          input.venueAddress,
          input.latitude ?? null,
          input.longitude ?? null,
          input.isPublic,
          input.dressCode || null,
          req.params.partyId,
        ]
      );
      await search.indexParty?.(rows[0].id).catch((e) => console.warn('[search sync]', e.message));
      res.json({ party: rows[0] });
    })
  );

  app.delete(
    '/api/parties/:partyId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureHost(membership);
      await db.query('DELETE FROM parties WHERE id = $1', [req.params.partyId]);
      await search.deleteParty?.(req.params.partyId).catch((e) => console.warn('[search sync]', e.message));
      res.status(204).send();
    })
  );

  // --- Invitations (Generate & Validate without requiring app install / login) ---
  app.get(
    '/api/parties/:partyId/invitations',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureHost(membership);
      const { rows } = await db.query(
        `SELECT i.*, r.status AS rsvp_status, r.reason AS rsvp_reason, r.plus_ones
         FROM invitations i
         LEFT JOIN rsvps r ON r.invitation_id = i.id
         WHERE i.party_id = $1
         ORDER BY i.created_at DESC`,
        [req.params.partyId]
      );
      const invitations = rows.map((inv) => ({
        ...inv,
        inviteUrl: `${config.publicBaseUrl}/invite/${inv.token}`,
      }));
      res.json({ invitations });
    })
  );

  app.post(
    '/api/parties/:partyId/invitations',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureHost(membership);
      const input = parseOrThrow(invitationInputSchema, req.body);
      const token = generateInviteToken();
      const { rows } = await db.query(
        `INSERT INTO invitations (
           party_id, token, recipient_name, recipient_email, recipient_phone,
           personalized_message, expires_at, created_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
         RETURNING *`,
        [
          req.params.partyId,
          token,
          input.recipientName,
          input.recipientEmail || null,
          input.recipientPhone || null,
          input.personalizedMessage,
          input.expiresAt || null,
          req.user.id,
        ]
      );
      const invitation = rows[0];
      const inviteUrl = `${config.publicBaseUrl}/invite/${invitation.token}`;
      const shareMessage =
        `${input.personalizedMessage ? `${input.personalizedMessage}\n\n` : ''}` +
        `You're invited! Open your invitation & RSVP (no app needed): ${inviteUrl}`;
      res.status(201).json({
        invitation: { ...invitation, inviteUrl, shareMessage },
      });
    })
  );

  // Public invite viewer (token-validated, no login required)
  app.get(
    '/api/invitations/:token',
    asyncHandler(async (req, res) => {
      const { rows } = await db.query(
        `SELECT i.id, i.party_id, i.token, i.recipient_name, i.recipient_email,
                i.personalized_message, i.status, i.expires_at,
                p.title, p.description, p.starts_at, p.ends_at,
                p.venue_name, p.venue_address, p.latitude, p.longitude, p.dress_code,
                u.display_name AS host_name
         FROM invitations i
         JOIN parties p ON p.id = i.party_id
         JOIN users u ON u.id = p.host_id
         WHERE i.token = $1`,
        [req.params.token]
      );
      const invitation = rows[0];
      if (!invitation) throw new HttpError(404, 'Invitation not found');
      if (invitation.status === 'revoked') throw new HttpError(410, 'This invitation has been revoked');
      if (invitation.expires_at && new Date(invitation.expires_at) < new Date()) {
        throw new HttpError(410, 'This invitation has expired');
      }

      if (invitation.status === 'pending') {
        await db.query(
          `UPDATE invitations SET status = 'opened', opened_at = NOW(), updated_at = NOW() WHERE id = $1`,
          [invitation.id]
        );
        invitation.status = 'opened';
      }

      const [rsvpRes, menuRes, prefRes, annRes] = await Promise.all([
        db.query('SELECT * FROM rsvps WHERE invitation_id = $1', [invitation.id]),
        db.query('SELECT * FROM menu_items WHERE party_id = $1 ORDER BY category, created_at', [
          invitation.party_id,
        ]),
        db.query(
          'SELECT * FROM food_preferences WHERE invitation_id = $1 ORDER BY created_at DESC',
          [invitation.id]
        ),
        db.query(
          'SELECT id, title, body, created_at FROM announcements WHERE party_id = $1 ORDER BY created_at DESC LIMIT 10',
          [invitation.party_id]
        ),
      ]);

      res.json({
        invitation,
        rsvp: rsvpRes.rows[0] || null,
        menu: menuRes.rows,
        foodPreferences: prefRes.rows,
        announcements: annRes.rows,
      });
    })
  );

  // Guest RSVP via invite token (works without installing the app or logging in)
  app.post(
    '/api/invitations/:token/rsvp',
    optionalAuth,
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(rsvpInputSchema, req.body);
      const invRes = await db.query(
        `SELECT i.*, p.host_id, p.title AS party_title
         FROM invitations i
         JOIN parties p ON p.id = i.party_id
         WHERE i.token = $1`,
        [req.params.token]
      );
      const invitation = invRes.rows[0];
      if (!invitation) throw new HttpError(404, 'Invitation not found');
      if (invitation.status === 'revoked') throw new HttpError(410, 'This invitation has been revoked');
      if (invitation.expires_at && new Date(invitation.expires_at) < new Date()) {
        throw new HttpError(410, 'This invitation has expired');
      }

      const guestName = input.guestName || invitation.recipient_name;
      const guestEmail = input.guestEmail || invitation.recipient_email || null;

      const client = await db.connect();
      try {
        await client.query('BEGIN');
        const prevRes = await client.query('SELECT * FROM rsvps WHERE invitation_id = $1', [
          invitation.id,
        ]);
        const prev = prevRes.rows[0] || null;

        let rsvp;
        if (prev) {
          const upd = await client.query(
            `UPDATE rsvps
             SET guest_name = $1, guest_email = $2, status = $3, reason = $4,
                 plus_ones = $5, user_id = COALESCE(user_id, $6), updated_at = NOW()
             WHERE id = $7
             RETURNING *`,
            [
              guestName,
              guestEmail,
              input.status,
              input.reason || null,
              input.plusOnes,
              req.user?.id || null,
              prev.id,
            ]
          );
          rsvp = upd.rows[0];
        } else {
          const ins = await client.query(
            `INSERT INTO rsvps (
               party_id, invitation_id, user_id, guest_name, guest_email,
               status, reason, plus_ones
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
             RETURNING *`,
            [
              invitation.party_id,
              invitation.id,
              req.user?.id || null,
              guestName,
              guestEmail,
              input.status,
              input.reason || null,
              input.plusOnes,
            ]
          );
          rsvp = ins.rows[0];
        }

        await client.query(
          `INSERT INTO rsvp_history (rsvp_id, party_id, previous_status, new_status, reason, changed_by_name)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [rsvp.id, invitation.party_id, prev?.status || null, input.status, input.reason || null, guestName]
        );

        await client.query(
          `UPDATE invitations SET status = 'responded', updated_at = NOW() WHERE id = $1`,
          [invitation.id]
        );

        // Link signed-in user as party member on acceptance so they can access chat & gallery
        if (req.user && input.status === 'accepted') {
          await client.query(
            `INSERT INTO party_members (party_id, user_id, role)
             VALUES ($1, $2, 'guest')
             ON CONFLICT (party_id, user_id) DO NOTHING`,
            [invitation.party_id, req.user.id]
          );
        }

        const notif = buildRsvpNotification({
          previousStatus: prev?.status || null,
          newStatus: input.status,
          guestName,
          partyTitle: invitation.party_title,
          reason: input.reason || '',
        });

        await client.query(
          `INSERT INTO notifications (recipient_id, party_id, type, title, message, payload)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            invitation.host_id,
            invitation.party_id,
            notif.type,
            notif.title,
            notif.message,
            JSON.stringify({ rsvpId: rsvp.id, status: input.status, reason: input.reason || null }),
          ]
        );

        await client.query('COMMIT');
        await Promise.all([
          search.indexGuestRsvp?.(rsvp.id),
          search.indexParty?.(invitation.party_id),
        ]).catch((e) => console.warn('[search sync]', e.message));
        res.json({ rsvp });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    })
  );

  // Guest food preference via invite token (no login required)
  app.post(
    '/api/invitations/:token/food-preferences',
    optionalAuth,
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(foodPrefSchema, req.body);
      const invRes = await db.query('SELECT * FROM invitations WHERE token = $1', [
        req.params.token,
      ]);
      const invitation = invRes.rows[0];
      if (!invitation) throw new HttpError(404, 'Invitation not found');

      const { rows } = await db.query(
        `INSERT INTO food_preferences (
           party_id, user_id, invitation_id, guest_name, pref_type, item, notes
         ) VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING *`,
        [
          invitation.party_id,
          req.user?.id || null,
          invitation.id,
          input.guestName || invitation.recipient_name,
          input.prefType,
          input.item,
          input.notes,
        ]
      );
      res.status(201).json({ preference: rows[0] });
    })
  );

  // Authenticated member RSVP / bail-out
  app.post(
    '/api/parties/:partyId/rsvp',
    requireAuth,
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(rsvpInputSchema, req.body);
      const partyRes = await db.query('SELECT id, host_id, title, is_public FROM parties WHERE id = $1', [
        req.params.partyId,
      ]);
      const party = partyRes.rows[0];
      if (!party) throw new HttpError(404, 'Party not found');

      const membership = await getPartyMembership(db, party.id, req.user.id);
      if (!party.is_public && !membership.isMember) {
        throw new HttpError(403, 'You need an invitation to RSVP to this private party');
      }

      const guestName = input.guestName || req.user.display_name;
      const client = await db.connect();
      try {
        await client.query('BEGIN');
        const prevRes = await client.query(
          'SELECT * FROM rsvps WHERE party_id = $1 AND user_id = $2',
          [party.id, req.user.id]
        );
        const prev = prevRes.rows[0] || null;
        let rsvp;

        if (prev) {
          const upd = await client.query(
            `UPDATE rsvps
             SET guest_name = $1, status = $2, reason = $3, plus_ones = $4, updated_at = NOW()
             WHERE id = $5
             RETURNING *`,
            [guestName, input.status, input.reason || null, input.plusOnes, prev.id]
          );
          rsvp = upd.rows[0];
        } else {
          const ins = await client.query(
            `INSERT INTO rsvps (party_id, user_id, guest_name, guest_email, status, reason, plus_ones)
             VALUES ($1,$2,$3,$4,$5,$6,$7)
             RETURNING *`,
            [party.id, req.user.id, guestName, req.user.email, input.status, input.reason || null, input.plusOnes]
          );
          rsvp = ins.rows[0];
        }

        await client.query(
          `INSERT INTO rsvp_history (rsvp_id, party_id, previous_status, new_status, reason, changed_by_name)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [rsvp.id, party.id, prev?.status || null, input.status, input.reason || null, guestName]
        );

        if (input.status === 'accepted') {
          await client.query(
            `INSERT INTO party_members (party_id, user_id, role)
             VALUES ($1, $2, 'guest')
             ON CONFLICT (party_id, user_id) DO NOTHING`,
            [party.id, req.user.id]
          );
        }

        const notif = buildRsvpNotification({
          previousStatus: prev?.status || null,
          newStatus: input.status,
          guestName,
          partyTitle: party.title,
          reason: input.reason || '',
        });

        await client.query(
          `INSERT INTO notifications (recipient_id, party_id, type, title, message, payload)
           VALUES ($1,$2,$3,$4,$5,$6)`,
          [
            party.host_id,
            party.id,
            notif.type,
            notif.title,
            notif.message,
            JSON.stringify({ rsvpId: rsvp.id, status: input.status, reason: input.reason || null }),
          ]
        );

        await client.query('COMMIT');
        await Promise.all([
          search.indexGuestRsvp?.(rsvp.id),
          search.indexParty?.(party.id),
        ]).catch((e) => console.warn('[search sync]', e.message));
        res.json({ rsvp });
      } catch (err) {
        await client.query('ROLLBACK');
        throw err;
      } finally {
        client.release();
      }
    })
  );

  // Host RSVP dashboard & history
  app.get(
    '/api/parties/:partyId/rsvps',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureHost(membership);
      const [rsvpsRes, historyRes] = await Promise.all([
        db.query('SELECT * FROM rsvps WHERE party_id = $1 ORDER BY updated_at DESC', [
          req.params.partyId,
        ]),
        db.query(
          'SELECT * FROM rsvp_history WHERE party_id = $1 ORDER BY changed_at DESC LIMIT 100',
          [req.params.partyId]
        ),
      ]);

      const counts = { accepted: 0, declined: 0, cancelled: 0, totalPlusOnes: 0 };
      for (const r of rsvpsRes.rows) {
        if (counts[r.status] !== undefined) counts[r.status] += 1;
        if (r.status === 'accepted') counts.totalPlusOnes += r.plus_ones || 0;
      }

      res.json({ counts, rsvps: rsvpsRes.rows, history: historyRes.rows });
    })
  );

  // --- Menu & Food Preferences ---
  app.get(
    '/api/parties/:partyId/menu',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureMember(membership);
      const [menuRes, prefsRes] = await Promise.all([
        db.query('SELECT * FROM menu_items WHERE party_id = $1 ORDER BY category, created_at', [
          req.params.partyId,
        ]),
        db.query('SELECT * FROM food_preferences WHERE party_id = $1 ORDER BY created_at DESC', [
          req.params.partyId,
        ]),
      ]);
      res.json({
        items: menuRes.rows,
        preferences: prefsRes.rows,
        summary: summarizeFoodPreferences(prefsRes.rows),
      });
    })
  );

  app.post(
    '/api/parties/:partyId/menu',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureHost(membership);
      const input = parseOrThrow(menuItemSchema, req.body);
      const { rows } = await db.query(
        `INSERT INTO menu_items (party_id, title, category, description, dietary_tags, created_by)
         VALUES ($1,$2,$3,$4,$5,$6)
         RETURNING *`,
        [req.params.partyId, input.title, input.category, input.description, input.dietaryTags, req.user.id]
      );
      res.status(201).json({ item: rows[0] });
    })
  );

  app.delete(
    '/api/parties/:partyId/menu/:itemId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureHost(membership);
      await db.query('DELETE FROM menu_items WHERE id = $1 AND party_id = $2', [
        req.params.itemId,
        req.params.partyId,
      ]);
      res.status(204).send();
    })
  );

  app.post(
    '/api/parties/:partyId/food-preferences',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureMember(membership);
      const input = parseOrThrow(foodPrefSchema, req.body);
      const { rows } = await db.query(
        `INSERT INTO food_preferences (
           party_id, user_id, guest_name, pref_type, item, notes
         ) VALUES ($1,$2,$3,$4,$5,$6)
         RETURNING *`,
        [
          req.params.partyId,
          req.user.id,
          input.guestName || req.user.display_name,
          input.prefType,
          input.item,
          input.notes,
        ]
      );
      res.status(201).json({ preference: rows[0] });
    })
  );

  // --- Route Finding via GraphHopper (with clean fallback) ---
  app.post(
    '/api/parties/:partyId/route',
    optionalAuth,
    asyncHandler(async (req, res) => {
      const input = parseOrThrow(routeInputSchema, req.body);
      const { rows } = await db.query(
        'SELECT id, venue_name, venue_address, latitude, longitude, is_public FROM parties WHERE id = $1',
        [req.params.partyId]
      );
      const party = rows[0];
      if (!party) throw new HttpError(404, 'Party not found');
      if (party.latitude == null || party.longitude == null) {
        throw new HttpError(400, 'Party venue does not have map coordinates set yet.');
      }

      const route = await routing.calculateRoute({
        from: { lat: input.fromLat, lng: input.fromLng },
        to: { lat: Number(party.latitude), lng: Number(party.longitude) },
        profile: input.profile,
      });

      res.json({
        destination: {
          venueName: party.venue_name,
          venueAddress: party.venue_address,
          lat: Number(party.latitude),
          lng: Number(party.longitude),
        },
        route,
      });
    })
  );

  // --- Party Chat (Strictly Authorized Party Members Only; polling/SSE friendly for Knative) ---
  app.get(
    '/api/parties/:partyId/chat',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureMember(membership);
      const after = req.query.after ? new Date(String(req.query.after)) : null;
      const hasValidAfter = after && !Number.isNaN(after.getTime());

      const { rows } = hasValidAfter
        ? await db.query(
            `SELECT m.id, m.party_id, m.sender_id, u.display_name AS sender_name, m.body, m.created_at
             FROM chat_messages m
             JOIN users u ON u.id = m.sender_id
             WHERE m.party_id = $1 AND m.created_at > $2
             ORDER BY m.created_at ASC
             LIMIT 200`,
            [req.params.partyId, after.toISOString()]
          )
        : await db.query(
            `SELECT m.id, m.party_id, m.sender_id, u.display_name AS sender_name, m.body, m.created_at
             FROM chat_messages m
             JOIN users u ON u.id = m.sender_id
             WHERE m.party_id = $1
             ORDER BY m.created_at ASC
             LIMIT 200`,
            [req.params.partyId]
          );

      res.json({ messages: rows });
    })
  );

  app.post(
    '/api/parties/:partyId/chat',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureMember(membership);
      const input = parseOrThrow(chatMessageSchema, req.body);
      const { rows } = await db.query(
        `INSERT INTO chat_messages (party_id, sender_id, body)
         VALUES ($1, $2, $3)
         RETURNING id, party_id, sender_id, body, created_at`,
        [req.params.partyId, req.user.id, input.body]
      );
      res.status(201).json({
        message: { ...rows[0], sender_name: req.user.display_name },
      });
    })
  );

  // --- Party Photo Gallery (SeaweedFS S3 Storage + Metadata in PostgreSQL) ---
  app.get(
    '/api/parties/:partyId/photos',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureMember(membership);
      const { rows } = await db.query(
        `SELECT p.id, p.party_id, p.uploader_id, u.display_name AS uploader_name,
                p.storage_key, p.original_filename, p.content_type, p.size_bytes,
                p.caption, p.created_at
         FROM photos p
         JOIN users u ON u.id = p.uploader_id
         WHERE p.party_id = $1
         ORDER BY p.created_at DESC`,
        [req.params.partyId]
      );

      const photos = rows.map((photo) => ({
        ...photo,
        downloadUrl: `/api/parties/${req.params.partyId}/photos/${photo.id}/content`,
      }));
      res.json({ photos });
    })
  );

  app.post(
    '/api/parties/:partyId/photos',
    requireAuth,
    upload.single('photo'),
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureMember(membership);
      if (!req.file) throw new HttpError(400, 'Please attach an image file in the "photo" field.');

      const validation = validateImageUpload(
        { contentType: req.file.mimetype, sizeBytes: req.file.size },
        config.maxUploadBytes
      );
      if (!validation.ok) throw new HttpError(400, validation.error);

      const storageKey = buildStorageKey(
        req.params.partyId,
        req.file.originalname,
        req.file.mimetype
      );
      await storage.uploadObject({
        key: storageKey,
        body: req.file.buffer,
        contentType: req.file.mimetype,
      });

      const caption = String(req.body?.caption || '').trim().slice(0, 300);
      const { rows } = await db.query(
        `INSERT INTO photos (
           party_id, uploader_id, storage_key, original_filename,
           content_type, size_bytes, caption
         ) VALUES ($1,$2,$3,$4,$5,$6,$7)
         RETURNING *`,
        [
          req.params.partyId,
          req.user.id,
          storageKey,
          req.file.originalname || 'photo',
          req.file.mimetype,
          req.file.size,
          caption,
        ]
      );

      res.status(201).json({
        photo: {
          ...rows[0],
          uploader_name: req.user.display_name,
          downloadUrl: `/api/parties/${req.params.partyId}/photos/${rows[0].id}/content`,
        },
      });
    })
  );

  app.get(
    '/api/parties/:partyId/photos/:photoId/content',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureMember(membership);
      const { rows } = await db.query(
        'SELECT storage_key, content_type, original_filename FROM photos WHERE id = $1 AND party_id = $2',
        [req.params.photoId, req.params.partyId]
      );
      const photo = rows[0];
      if (!photo) throw new HttpError(404, 'Photo not found');

      const obj = await storage.getObjectStream(photo.storage_key);
      res.setHeader('Content-Type', photo.content_type || obj.contentType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      if (obj.contentLength) res.setHeader('Content-Length', String(obj.contentLength));
      if (typeof obj.body?.pipe === 'function') {
        obj.body.pipe(res);
      } else {
        const buf = Buffer.from(await obj.body.transformToByteArray());
        res.send(buf);
      }
    })
  );

  app.delete(
    '/api/parties/:partyId/photos/:photoId',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureMember(membership);
      const { rows } = await db.query(
        'SELECT * FROM photos WHERE id = $1 AND party_id = $2',
        [req.params.photoId, req.params.partyId]
      );
      const photo = rows[0];
      if (!photo) throw new HttpError(404, 'Photo not found');
      if (!membership.isHost && photo.uploader_id !== req.user.id) {
        throw new HttpError(403, 'Only the host or uploader can delete this photo');
      }
      await storage.deleteObject(photo.storage_key);
      await db.query('DELETE FROM photos WHERE id = $1', [photo.id]);
      res.status(204).send();
    })
  );

  // --- Announcements ---
  app.get(
    '/api/parties/:partyId/announcements',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureMember(membership);
      const { rows } = await db.query(
        `SELECT a.id, a.party_id, a.author_id, u.display_name AS author_name, a.title, a.body, a.created_at
         FROM announcements a
         LEFT JOIN users u ON u.id = a.author_id
         WHERE a.party_id = $1
         ORDER BY a.created_at DESC`,
        [req.params.partyId]
      );
      res.json({ announcements: rows });
    })
  );

  app.post(
    '/api/parties/:partyId/announcements',
    requireAuth,
    asyncHandler(async (req, res) => {
      const membership = await getPartyMembership(db, req.params.partyId, req.user.id);
      ensureHost(membership);
      const input = parseOrThrow(announcementSchema, req.body);
      const { rows } = await db.query(
        `INSERT INTO announcements (party_id, author_id, title, body)
         VALUES ($1,$2,$3,$4)
         RETURNING *`,
        [req.params.partyId, req.user.id, input.title, input.body]
      );
      await search.indexAnnouncement?.(rows[0].id).catch((e) => console.warn('[search sync]', e.message));
      res.status(201).json({
        announcement: { ...rows[0], author_name: req.user.display_name },
      });
    })
  );

  // --- Error Handler ---
  app.use((err, _req, res, _next) => {
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: `Image exceeds maximum size of ${Math.round(config.maxUploadBytes / (1024 * 1024))} MB.`,
      });
    }
    const status = err.status || 500;
    if (status >= 500) {
      console.error('[backend error]', err);
    }
    res.status(status).json({
      error: status >= 500 ? 'Internal server error' : err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  });

  return app;
}
