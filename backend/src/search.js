// Search provider layer: OpenSearch (primary) with automatic fallback to PostgreSQL FTS.
export function createPostgresSearchService(db) {
  async function search({ query, userId }) {
    const trimmed = String(query || '').trim();
    if (!trimmed) {
      return { query: '', engine: 'postgresql', parties: [], announcements: [], guests: [] };
    }

    const partiesResult = await db.query(
      `SELECT DISTINCT p.id, p.title, p.description, p.starts_at, p.venue_name, p.venue_address,
              p.is_public, p.host_id,
              ts_rank(p.search_vector, plainto_tsquery('english', $1)) AS rank
       FROM parties p
       LEFT JOIN party_members pm ON pm.party_id = p.id AND pm.user_id = $2
       WHERE (p.is_public = TRUE OR p.host_id = $2 OR pm.user_id IS NOT NULL)
         AND (
           p.search_vector @@ plainto_tsquery('english', $1)
           OR p.title ILIKE '%' || $1 || '%'
           OR p.venue_name ILIKE '%' || $1 || '%'
           OR p.venue_address ILIKE '%' || $1 || '%'
         )
       ORDER BY rank DESC, p.starts_at ASC
       LIMIT 20`,
      [trimmed, userId]
    );

    let announcements = [];
    let guests = [];
    if (userId) {
      const annResult = await db.query(
        `SELECT a.id, a.party_id, p.title AS party_title, a.title, a.body, a.created_at
         FROM announcements a
         JOIN parties p ON p.id = a.party_id
         LEFT JOIN party_members pm ON pm.party_id = p.id AND pm.user_id = $2
         WHERE (p.host_id = $2 OR pm.user_id IS NOT NULL)
           AND (
             a.search_vector @@ plainto_tsquery('english', $1)
             OR a.title ILIKE '%' || $1 || '%'
             OR a.body ILIKE '%' || $1 || '%'
           )
         ORDER BY a.created_at DESC
         LIMIT 20`,
        [trimmed, userId]
      );
      announcements = annResult.rows;

      const guestResult = await db.query(
        `SELECT r.id, r.party_id, p.title AS party_title, r.guest_name, r.status, r.reason
         FROM rsvps r
         JOIN parties p ON p.id = r.party_id
         WHERE p.host_id = $2
           AND (r.guest_name ILIKE '%' || $1 || '%' OR coalesce(r.guest_email, '') ILIKE '%' || $1 || '%')
         ORDER BY r.updated_at DESC
         LIMIT 20`,
        [trimmed, userId]
      );
      guests = guestResult.rows;
    }

    return {
      query: trimmed,
      engine: 'postgresql',
      parties: partiesResult.rows,
      announcements,
      guests,
    };
  }

  return {
    engine: 'postgresql',
    search,
    ensureIndices: async () => {},
    reindexAll: async () => {},
    indexParty: async () => {},
    deleteParty: async () => {},
    indexAnnouncement: async () => {},
    indexGuestRsvp: async () => {},
  };
}

export function createOpenSearchService({ searchConfig, db, fetchImpl = fetch }) {
  const baseUrl = searchConfig.opensearchUrl.replace(/\/$/, '');
  const prefix = searchConfig.indexPrefix || 'hosting-parties';
  const timeoutMs = searchConfig.timeoutMs || 5000;
  const fallback = createPostgresSearchService(db);

  const indices = {
    parties: `${prefix}-parties`,
    announcements: `${prefix}-announcements`,
    guests: `${prefix}-guests`,
  };

  async function osRequest(path, { method = 'GET', body } = {}) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });
      const text = await res.text();
      let json = null;
      try {
        json = text ? JSON.parse(text) : null;
      } catch {
        json = null;
      }
      if (!res.ok) {
        const err = new Error(`OpenSearch ${method} ${path} failed (${res.status}): ${text.slice(0, 200)}`);
        err.status = res.status;
        throw err;
      }
      return json;
    } finally {
      clearTimeout(timer);
    }
  }

  async function createIndexIfMissing(indexName, mappings) {
    try {
      await osRequest(`/${indexName}`, { method: 'HEAD' });
    } catch (err) {
      if (err.status === 404) {
        await osRequest(`/${indexName}`, {
          method: 'PUT',
          body: {
            settings: { number_of_shards: 1, number_of_replicas: 0 },
            mappings,
          },
        });
      } else {
        throw err;
      }
    }
  }

  async function ensureIndices() {
    await Promise.all([
      createIndexIfMissing(indices.parties, {
        properties: {
          id: { type: 'keyword' },
          title: { type: 'text', fields: { keyword: { type: 'keyword' } } },
          description: { type: 'text' },
          venue_name: { type: 'text' },
          venue_address: { type: 'text' },
          starts_at: { type: 'date' },
          is_public: { type: 'boolean' },
          host_id: { type: 'keyword' },
          member_ids: { type: 'keyword' },
        },
      }),
      createIndexIfMissing(indices.announcements, {
        properties: {
          id: { type: 'keyword' },
          party_id: { type: 'keyword' },
          party_title: { type: 'text' },
          title: { type: 'text' },
          body: { type: 'text' },
          created_at: { type: 'date' },
          host_id: { type: 'keyword' },
          member_ids: { type: 'keyword' },
        },
      }),
      createIndexIfMissing(indices.guests, {
        properties: {
          id: { type: 'keyword' },
          party_id: { type: 'keyword' },
          party_title: { type: 'text' },
          guest_name: { type: 'text' },
          guest_email: { type: 'text' },
          status: { type: 'keyword' },
          reason: { type: 'text' },
          host_id: { type: 'keyword' },
          updated_at: { type: 'date' },
        },
      }),
    ]);
  }

  async function indexParty(partyId) {
    const { rows } = await db.query(
      `SELECT p.id, p.title, p.description, p.starts_at, p.venue_name, p.venue_address,
              p.is_public, p.host_id,
              COALESCE(array_agg(pm.user_id) FILTER (WHERE pm.user_id IS NOT NULL), '{}') AS member_ids
       FROM parties p
       LEFT JOIN party_members pm ON pm.party_id = p.id
       WHERE p.id = $1
       GROUP BY p.id`,
      [partyId]
    );
    if (!rows[0]) {
      await deleteParty(partyId);
      return;
    }
    await osRequest(`/${indices.parties}/_doc/${encodeURIComponent(partyId)}?refresh=wait_for`, {
      method: 'PUT',
      body: rows[0],
    });
    // Keep member_ids in sync for existing announcements belonging to this party
    const annRows = await db.query('SELECT id FROM announcements WHERE party_id = $1', [partyId]);
    for (const ann of annRows.rows) {
      await indexAnnouncement(ann.id);
    }
  }

  async function deleteParty(partyId) {
    try {
      await osRequest(`/${indices.parties}/_doc/${encodeURIComponent(partyId)}?refresh=wait_for`, {
        method: 'DELETE',
      });
    } catch (err) {
      if (err.status !== 404) throw err;
    }
    // Remove party's announcements & guest RSVPs from search indices
    const deleteByParty = { query: { term: { party_id: partyId } } };
    await Promise.all([
      osRequest(`/${indices.announcements}/_delete_by_query?refresh=true&conflicts=proceed`, {
        method: 'POST',
        body: deleteByParty,
      }).catch(() => {}),
      osRequest(`/${indices.guests}/_delete_by_query?refresh=true&conflicts=proceed`, {
        method: 'POST',
        body: deleteByParty,
      }).catch(() => {}),
    ]);
  }

  async function indexAnnouncement(announcementId) {
    const { rows } = await db.query(
      `SELECT a.id, a.party_id, p.title AS party_title, a.title, a.body, a.created_at, p.host_id,
              COALESCE(array_agg(pm.user_id) FILTER (WHERE pm.user_id IS NOT NULL), '{}') AS member_ids
       FROM announcements a
       JOIN parties p ON p.id = a.party_id
       LEFT JOIN party_members pm ON pm.party_id = p.id
       WHERE a.id = $1
       GROUP BY a.id, p.title, p.host_id`,
      [announcementId]
    );
    if (!rows[0]) return;
    await osRequest(`/${indices.announcements}/_doc/${encodeURIComponent(announcementId)}?refresh=wait_for`, {
      method: 'PUT',
      body: rows[0],
    });
  }

  async function indexGuestRsvp(rsvpId) {
    const { rows } = await db.query(
      `SELECT r.id, r.party_id, p.title AS party_title, r.guest_name, r.guest_email,
              r.status, r.reason, r.updated_at, p.host_id
       FROM rsvps r
       JOIN parties p ON p.id = r.party_id
       WHERE r.id = $1`,
      [rsvpId]
    );
    if (!rows[0]) return;
    await osRequest(`/${indices.guests}/_doc/${encodeURIComponent(rsvpId)}?refresh=wait_for`, {
      method: 'PUT',
      body: rows[0],
    });
  }

  async function reindexAll() {
    await ensureIndices();
    const [partiesRes, annRes, rsvpsRes] = await Promise.all([
      db.query('SELECT id FROM parties'),
      db.query('SELECT id FROM announcements'),
      db.query('SELECT id FROM rsvps'),
    ]);
    for (const row of partiesRes.rows) await indexParty(row.id);
    for (const row of annRes.rows) await indexAnnouncement(row.id);
    for (const row of rsvpsRes.rows) await indexGuestRsvp(row.id);
  }

  async function search({ query, userId }) {
    const trimmed = String(query || '').trim();
    if (!trimmed) {
      return { query: '', engine: 'opensearch', parties: [], announcements: [], guests: [] };
    }

    const partyVisibility = userId
      ? {
          bool: {
            should: [
              { term: { is_public: true } },
              { term: { host_id: userId } },
              { term: { member_ids: userId } },
            ],
            minimum_should_match: 1,
          },
        }
      : { term: { is_public: true } };

    const partyQuery = {
      size: 20,
      query: {
        bool: {
          filter: [partyVisibility],
          must: [
            {
              multi_match: {
                query: trimmed,
                fields: ['title^3', 'venue_name^2', 'venue_address', 'description'],
                type: 'best_fields',
                fuzziness: 'AUTO',
              },
            },
          ],
        },
      },
      sort: [{ _score: 'desc' }, { starts_at: 'asc' }],
    };

    try {
      const partyData = await osRequest(`/${indices.parties}/_search`, {
        method: 'POST',
        body: partyQuery,
      });

      const parties = (partyData?.hits?.hits || []).map((h) => ({
        id: h._source.id,
        title: h._source.title,
        description: h._source.description,
        starts_at: h._source.starts_at,
        venue_name: h._source.venue_name,
        venue_address: h._source.venue_address,
        is_public: h._source.is_public,
        host_id: h._source.host_id,
        rank: h._score || 0,
      }));

      let announcements = [];
      let guests = [];
      if (userId) {
        const [annData, guestData] = await Promise.all([
          osRequest(`/${indices.announcements}/_search`, {
            method: 'POST',
            body: {
              size: 20,
              query: {
                bool: {
                  filter: [
                    {
                      bool: {
                        should: [{ term: { host_id: userId } }, { term: { member_ids: userId } }],
                        minimum_should_match: 1,
                      },
                    },
                  ],
                  must: [
                    {
                      multi_match: {
                        query: trimmed,
                        fields: ['title^2', 'body', 'party_title'],
                        fuzziness: 'AUTO',
                      },
                    },
                  ],
                },
              },
              sort: [{ created_at: 'desc' }],
            },
          }),
          osRequest(`/${indices.guests}/_search`, {
            method: 'POST',
            body: {
              size: 20,
              query: {
                bool: {
                  filter: [{ term: { host_id: userId } }],
                  must: [
                    {
                      multi_match: {
                        query: trimmed,
                        fields: ['guest_name^2', 'guest_email', 'party_title'],
                        fuzziness: 'AUTO',
                      },
                    },
                  ],
                },
              },
              sort: [{ updated_at: 'desc' }],
            },
          }),
        ]);

        announcements = (annData?.hits?.hits || []).map((h) => ({
          id: h._source.id,
          party_id: h._source.party_id,
          party_title: h._source.party_title,
          title: h._source.title,
          body: h._source.body,
          created_at: h._source.created_at,
        }));

        guests = (guestData?.hits?.hits || []).map((h) => ({
          id: h._source.id,
          party_id: h._source.party_id,
          party_title: h._source.party_title,
          guest_name: h._source.guest_name,
          status: h._source.status,
          reason: h._source.reason,
        }));
      }

      return { query: trimmed, engine: 'opensearch', parties, announcements, guests };
    } catch (err) {
      console.warn(`[search] OpenSearch unavailable (${err.message}); falling back to PostgreSQL FTS`);
      return fallback.search({ query: trimmed, userId });
    }
  }

  return {
    engine: 'opensearch',
    ensureIndices,
    reindexAll,
    indexParty,
    deleteParty,
    indexAnnouncement,
    indexGuestRsvp,
    search,
  };
}

export function createSearchService(searchConfig, db) {
  if (searchConfig?.engine === 'opensearch' && searchConfig?.opensearchUrl) {
    return createOpenSearchService({ searchConfig, db });
  }
  return createPostgresSearchService(db);
}
