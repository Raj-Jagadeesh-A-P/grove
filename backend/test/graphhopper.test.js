import test from 'node:test';
import assert from 'node:assert/strict';
import {
  haversineDistanceMeters,
  createRoutingService,
} from '../src/graphhopper.js';

test('haversineDistanceMeters computes reasonable distance', () => {
  const d = haversineDistanceMeters(
    { lat: 12.9716, lng: 77.5946 },
    { lat: 12.9352, lng: 77.6245 }
  );
  assert.ok(d > 4500 && d < 6000, `Expected ~5.2km, got ${d}`);
});

test('createRoutingService parses GraphHopper route response', async () => {
  const fakeFetch = async () => ({
    ok: true,
    json: async () => ({
      paths: [
        {
          distance: 3420.4,
          time: 612000,
          points: {
            type: 'LineString',
            coordinates: [
              [77.59, 12.97],
              [77.62, 12.93],
            ],
          },
          instructions: [{ text: 'Head east', distance: 500, time: 60000 }],
        },
      ],
    }),
  });

  const routing = createRoutingService(
    { enabled: true, url: 'http://graphhopper:8989', timeoutMs: 2000 },
    fakeFetch
  );
  const res = await routing.calculateRoute({
    from: { lat: 12.97, lng: 77.59 },
    to: { lat: 12.93, lng: 77.62 },
    profile: 'car',
  });

  assert.equal(res.source, 'graphhopper');
  assert.equal(res.distanceMeters, 3420);
  assert.equal(res.durationSeconds, 612);
  assert.equal(res.instructions.length, 1);
});

test('createRoutingService falls back gracefully when GraphHopper is unreachable', async () => {
  const fakeFetch = async () => {
    throw new Error('ECONNREFUSED');
  };
  const routing = createRoutingService(
    { enabled: true, url: 'http://graphhopper:8989', timeoutMs: 1000 },
    fakeFetch
  );
  const res = await routing.calculateRoute({
    from: { lat: 12.97, lng: 77.59 },
    to: { lat: 12.93, lng: 77.62 },
    profile: 'bike',
  });

  assert.equal(res.source, 'fallback');
  assert.equal(res.profile, 'bike');
  assert.ok(res.distanceMeters > 0);
  assert.match(res.osmDirectionsUrl, /openstreetmap\.org\/directions/);
});
