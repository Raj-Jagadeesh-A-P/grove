import test from 'node:test';
import assert from 'node:assert/strict';
import { createOpenSearchService, createSearchService } from '../src/search.js';

test('createSearchService picks OpenSearch when configured', () => {
  const svc = createSearchService(
    { engine: 'opensearch', opensearchUrl: 'http://opensearch:9200' },
    { query: async () => ({ rows: [] }) }
  );
  assert.equal(svc.engine, 'opensearch');

  const pgSvc = createSearchService(
    { engine: 'postgresql', opensearchUrl: '' },
    { query: async () => ({ rows: [] }) }
  );
  assert.equal(pgSvc.engine, 'postgresql');
});

test('OpenSearch search scopes private parties by visibility/host/member', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, method: init?.method || 'GET', body: init?.body ? JSON.parse(init.body) : null });
    return {
      ok: true,
      status: 200,
      text: async () =>
        JSON.stringify({
          hits: {
            hits: url.includes('-parties/')
              ? [
                  {
                    _score: 2.5,
                    _source: {
                      id: 'p1',
                      title: 'Rooftop Bash',
                      description: 'Music and pizza',
                      starts_at: '2026-12-20T18:00:00Z',
                      venue_name: 'Sky Deck',
                      venue_address: 'MG Road',
                      is_public: false,
                      host_id: 'u1',
                    },
                  },
                ]
              : [],
          },
        }),
    };
  };

  const svc = createOpenSearchService({
    searchConfig: { opensearchUrl: 'http://opensearch:9200', indexPrefix: 'hp', timeoutMs: 2000 },
    db: { query: async () => ({ rows: [] }) },
    fetchImpl: fakeFetch,
  });

  // Anonymous search must filter to is_public: true only
  const anon = await svc.search({ query: 'Rooftop', userId: null });
  assert.equal(anon.engine, 'opensearch');
  assert.deepEqual(calls[0].body.query.bool.filter, [{ term: { is_public: true } }]);

  // Authenticated search checks is_public OR host_id OR member_ids and searches announcements/guests
  const authed = await svc.search({ query: 'Rooftop', userId: 'u1' });
  assert.equal(authed.engine, 'opensearch');
  assert.equal(authed.parties.length, 1);
  assert.equal(authed.parties[0].title, 'Rooftop Bash');
  const shouldClauses = calls[1].body.query.bool.filter[0].bool.should;
  assert.equal(shouldClauses.length, 3);
  assert.equal(calls.length, 4); // anon parties + authed (parties, announcements, guests)
});

test('OpenSearch falls back to PostgreSQL when unreachable', async () => {
  const fakeFetch = async () => {
    throw new Error('ECONNREFUSED');
  };
  const fakeDb = {
    async query(sql) {
      if (sql.includes('FROM parties p')) {
        return { rows: [{ id: 'p-fallback', title: 'Fallback Party' }] };
      }
      return { rows: [] };
    },
  };

  const svc = createOpenSearchService({
    searchConfig: { opensearchUrl: 'http://opensearch:9200', indexPrefix: 'hp', timeoutMs: 1000 },
    db: fakeDb,
    fetchImpl: fakeFetch,
  });

  const res = await svc.search({ query: 'Fallback', userId: null });
  assert.equal(res.engine, 'postgresql');
  assert.equal(res.parties[0].id, 'p-fallback');
});

test('indexParty writes document and deleteParty removes related docs', async () => {
  const calls = [];
  const fakeFetch = async (url, init) => {
    calls.push({ url, method: init?.method || 'GET', body: init?.body ? JSON.parse(init.body) : null });
    return { ok: true, status: 200, text: async () => '{}' };
  };
  const fakeDb = {
    async query(sql) {
      if (sql.includes('SELECT id FROM announcements')) return { rows: [] };
      return {
        rows: [
          {
            id: 'p-42',
            title: 'Garden Party',
            description: 'Tea & cakes',
            venue_name: 'Lawn',
            venue_address: '10 Park St',
            is_public: true,
            host_id: 'u1',
            member_ids: ['u1', 'u2'],
          },
        ],
      };
    },
  };

  const svc = createOpenSearchService({
    searchConfig: { opensearchUrl: 'http://opensearch:9200', indexPrefix: 'hp', timeoutMs: 2000 },
    db: fakeDb,
    fetchImpl: fakeFetch,
  });

  await svc.indexParty('p-42');
  assert.equal(calls[0].method, 'PUT');
  assert.match(calls[0].url, /\/hp-parties\/_doc\/p-42\?refresh=wait_for$/);
  assert.deepEqual(calls[0].body.member_ids, ['u1', 'u2']);

  await svc.deleteParty('p-42');
  assert.equal(calls[1].method, 'DELETE');
  assert.match(calls[2].url, /\/hp-announcements\/_delete_by_query/);
  assert.match(calls[3].url, /\/hp-guests\/_delete_by_query/);
});
