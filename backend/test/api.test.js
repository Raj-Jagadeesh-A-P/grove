import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

function createFakeServer({ user = null, membership = null, uploaded = [] } = {}) {
  const config = loadConfig({ PORT: '0', MAX_UPLOAD_BYTES: '1048576' });
  const fakeDb = {
    async query(sql, params) {
      if (sql.includes('SELECT 1')) return { rows: [{ '?column?': 1 }] };
      if (sql.includes('FROM parties p') && sql.includes('LEFT JOIN party_members')) {
        if (!membership) return { rows: [] };
        return { rows: [membership] };
      }
      if (sql.includes('FROM invitations i') && sql.includes('WHERE i.token = $1')) {
        if (params[0] === 'good-token') {
          return {
            rows: [
              {
                id: 'inv-1',
                party_id: 'party-1',
                token: 'good-token',
                recipient_name: 'Asha',
                recipient_email: 'asha@example.com',
                personalized_message: 'Come celebrate!',
                status: 'pending',
                expires_at: null,
                host_id: 'host-1',
                party_title: 'Rooftop Dinner',
                title: 'Rooftop Dinner',
                venue_name: 'Sky Deck',
                venue_address: '123 Main St',
              },
            ],
          };
        }
        return { rows: [] };
      }
      if (sql.includes('UPDATE invitations SET status')) return { rows: [] };
      if (sql.includes('SELECT * FROM rsvps')) return { rows: [] };
      if (sql.includes('SELECT * FROM menu_items')) return { rows: [] };
      if (sql.includes('SELECT * FROM food_preferences')) return { rows: [] };
      if (sql.includes('FROM announcements')) return { rows: [] };
      if (sql.includes('INSERT INTO rsvps')) {
        return { rows: [{ id: 'rsvp-1', party_id: 'party-1', status: params[5], reason: params[6] }] };
      }
      if (sql.includes('INSERT INTO rsvp_history')) return { rows: [] };
      if (sql.includes('INSERT INTO notifications')) return { rows: [] };
      if (sql.includes('INSERT INTO photos')) {
        return {
          rows: [
            {
              id: 'photo-1',
              party_id: params[0],
              uploader_id: params[1],
              storage_key: params[2],
              original_filename: params[3],
              content_type: params[4],
              size_bytes: params[5],
              caption: params[6],
            },
          ],
        };
      }
      return { rows: [] };
    },
    async connect() {
      return {
        query: this.query.bind(this),
        release() {},
      };
    },
  };

  const auth = {
    async resolveUser() {
      return user;
    },
  };

  const storage = {
    async uploadObject(obj) {
      uploaded.push(obj);
      return { key: obj.key };
    },
    async getObjectStream() {
      return { body: Buffer.from('img'), contentType: 'image/png', contentLength: 3 };
    },
    async deleteObject() {},
  };

  const routing = {
    async calculateRoute({ from, to, profile }) {
      return { source: 'mock', from, to, profile, distanceMeters: 1200, durationSeconds: 180 };
    },
  };

  const search = {
    async search({ query }) {
      return { query, engine: 'postgresql', parties: [], announcements: [], guests: [] };
    },
  };

  const app = createApp({ config, db: fakeDb, auth, storage, routing, search });
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

test('healthz and readyz probes return 200', async () => {
  const { server, baseUrl } = await createFakeServer();
  try {
    const health = await fetch(`${baseUrl}/healthz`);
    assert.equal(health.status, 200);
    const ready = await fetch(`${baseUrl}/readyz`);
    assert.equal(ready.status, 200);
  } finally {
    server.close();
  }
});

test('invite token opens without login and accepts RSVP', async () => {
  const { server, baseUrl } = await createFakeServer();
  try {
    const inv = await fetch(`${baseUrl}/api/invitations/good-token`);
    assert.equal(inv.status, 200);
    const invJson = await inv.json();
    assert.equal(invJson.invitation.title, 'Rooftop Dinner');

    const rsvp = await fetch(`${baseUrl}/api/invitations/good-token/rsvp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'accepted', plusOnes: 1 }),
    });
    assert.equal(rsvp.status, 200);

    const missing = await fetch(`${baseUrl}/api/invitations/nonexistent`);
    assert.equal(missing.status, 404);
  } finally {
    server.close();
  }
});

test('chat and gallery reject unauthenticated and non-member access', async () => {
  const unauth = await createFakeServer({ user: null });
  try {
    assert.equal((await fetch(`${unauth.baseUrl}/api/parties/p1/chat`)).status, 401);
    assert.equal((await fetch(`${unauth.baseUrl}/api/parties/p1/photos`)).status, 401);
  } finally {
    unauth.server.close();
  }

  const nonMember = await createFakeServer({
    user: { id: 'stranger-1', display_name: 'Stranger' },
    membership: { role: null, host_id: 'host-1' },
  });
  try {
    assert.equal((await fetch(`${nonMember.baseUrl}/api/parties/p1/chat`)).status, 403);
    assert.equal((await fetch(`${nonMember.baseUrl}/api/parties/p1/photos`)).status, 403);
  } finally {
    nonMember.server.close();
  }
});

test('photo upload sends bytes to SeaweedFS storage and records storage_key', async () => {
  const uploaded = [];
  const { server, baseUrl } = await createFakeServer({
    user: { id: 'member-1', display_name: 'Asha' },
    membership: { role: 'guest', host_id: 'host-1' },
    uploaded,
  });
  try {
    const form = new FormData();
    form.append('photo', new Blob([Uint8Array.from([137, 80, 78, 71])], { type: 'image/png' }), 'test.png');
    form.append('caption', 'Cake cutting');

    const res = await fetch(`${baseUrl}/api/parties/p1/photos`, {
      method: 'POST',
      body: form,
    });
    assert.equal(res.status, 201);
    const json = await res.json();
    assert.equal(uploaded.length, 1);
    assert.equal(json.photo.storage_key, uploaded[0].key);
    assert.equal(json.photo.caption, 'Cake cutting');
  } finally {
    server.close();
  }
});
