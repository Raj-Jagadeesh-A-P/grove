import crypto from 'node:crypto';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { HttpError } from './errors.js';

export function generateInviteToken() {
  return crypto.randomBytes(24).toString('base64url');
}

export function createAuthService(config, db) {
  const jwks = createRemoteJWKSet(new URL(config.keycloak.jwksUrl));

  const allowedIssuers = String(config.keycloak.issuer || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  async function verifyBearerToken(token) {
    const { payload } = await jwtVerify(token, jwks, {
      issuer: allowedIssuers.length === 1 ? allowedIssuers[0] : allowedIssuers,
    });
    return {
      sub: payload.sub,
      email: payload.email || null,
      displayName:
        payload.name ||
        [payload.given_name, payload.family_name].filter(Boolean).join(' ') ||
        payload.preferred_username ||
        payload.email ||
        'Party Guest',
      roles: payload.realm_access?.roles || [],
    };
  }

  async function upsertUser(claims) {
    const { rows } = await db.query(
      `INSERT INTO users (keycloak_sub, email, display_name)
       VALUES ($1, $2, $3)
       ON CONFLICT (keycloak_sub)
       DO UPDATE SET
         email = COALESCE(EXCLUDED.email, users.email),
         display_name = COALESCE(NULLIF(EXCLUDED.display_name, ''), users.display_name),
         updated_at = NOW()
       RETURNING id, keycloak_sub, email, display_name, avatar_url, bio, created_at, updated_at`,
      [claims.sub, claims.email, claims.displayName]
    );
    return rows[0];
  }

  async function resolveUser(req) {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (!token) throw new HttpError(401, 'Empty bearer token');
      let claims;
      try {
        claims = await verifyBearerToken(token);
      } catch (err) {
        throw new HttpError(401, 'Invalid or expired access token', err.message);
      }
      const user = await upsertUser(claims);
      return { ...user, roles: claims.roles };
    }

    if (config.devAllowHeaderAuth && req.headers['x-dev-user-sub']) {
      const user = await upsertUser({
        sub: String(req.headers['x-dev-user-sub']),
        email: req.headers['x-dev-user-email'] ? String(req.headers['x-dev-user-email']) : null,
        displayName: req.headers['x-dev-user-name']
          ? String(req.headers['x-dev-user-name'])
          : String(req.headers['x-dev-user-sub']),
      });
      return { ...user, roles: ['user', 'host'] };
    }

    return null;
  }

  return {
    verifyBearerToken,
    upsertUser,
    resolveUser,
  };
}

export function createAuthMiddleware(authService) {
  async function requireAuth(req, _res, next) {
    try {
      const user = await authService.resolveUser(req);
      if (!user) throw new HttpError(401, 'Authentication required');
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  }

  async function optionalAuth(req, _res, next) {
    try {
      req.user = await authService.resolveUser(req);
      next();
    } catch {
      req.user = null;
      next();
    }
  }

  return { requireAuth, optionalAuth };
}

export async function getPartyMembership(db, partyId, userId) {
  const { rows } = await db.query(
    `SELECT pm.role, p.host_id
     FROM parties p
     LEFT JOIN party_members pm ON pm.party_id = p.id AND pm.user_id = $2
     WHERE p.id = $1`,
    [partyId, userId]
  );
  if (!rows[0]) return { exists: false, role: null, isHost: false, isMember: false };
  const isHost = rows[0].host_id === userId || rows[0].role === 'host' || rows[0].role === 'cohost';
  const isMember = isHost || Boolean(rows[0].role);
  return { exists: true, role: rows[0].role, isHost, isMember };
}

export function ensureHost(membership) {
  if (!membership.exists) throw new HttpError(404, 'Party not found');
  if (!membership.isHost) throw new HttpError(403, 'Host permission required');
}

export function ensureMember(membership) {
  if (!membership.exists) throw new HttpError(404, 'Party not found');
  if (!membership.isMember) {
    throw new HttpError(403, 'Only authorized party members can access this resource');
  }
}
