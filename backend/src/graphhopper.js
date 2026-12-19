const EARTH_RADIUS_METERS = 6_371_000;
const PROFILE_SPEED_MPS = {
  car: 13.9, // ~50 km/h city average fallback
  bike: 4.5, // ~16 km/h
  foot: 1.4, // ~5 km/h
};

function toRad(deg) {
  return (deg * Math.PI) / 180;
}

export function haversineDistanceMeters(from, to) {
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function buildFallbackRoute({ from, to, profile = 'car', reason }) {
  const distanceMeters = Math.round(haversineDistanceMeters(from, to));
  const speed = PROFILE_SPEED_MPS[profile] || PROFILE_SPEED_MPS.car;
  const durationSeconds = Math.round(distanceMeters / speed);
  const osmProfile = profile === 'car' ? 'fossgis_osrm_car' : profile === 'bike' ? 'fossgis_osrm_bike' : 'fossgis_osrm_foot';
  const osmDirectionsUrl =
    `https://www.openstreetmap.org/directions?engine=${osmProfile}` +
    `&route=${from.lat},${from.lng};${to.lat},${to.lng}`;

  return {
    source: 'fallback',
    fallbackReason: reason,
    profile,
    distanceMeters,
    durationSeconds,
    geometry: {
      type: 'LineString',
      coordinates: [
        [from.lng, from.lat],
        [to.lng, to.lat],
      ],
    },
    instructions: [
      {
        text: 'Showing an estimated direct route. Open turn-by-turn directions for full navigation.',
        distanceMeters,
        timeMs: durationSeconds * 1000,
      },
    ],
    osmDirectionsUrl,
  };
}

export function createRoutingService(ghConfig, fetchImpl = fetch) {
  async function calculateRoute({ from, to, profile = 'car' }) {
    const safeProfile = ['car', 'bike', 'foot'].includes(profile) ? profile : 'car';

    if (!ghConfig.enabled) {
      return buildFallbackRoute({
        from,
        to,
        profile: safeProfile,
        reason: 'GraphHopper integration is disabled.',
      });
    }

    const params = new URLSearchParams({
      profile: safeProfile,
      points_encoded: 'false',
      instructions: 'true',
      locale: 'en',
    });
    params.append('point', `${from.lat},${from.lng}`);
    params.append('point', `${to.lat},${to.lng}`);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ghConfig.timeoutMs || 5000);

    try {
      const response = await fetchImpl(`${ghConfig.url}/route?${params.toString()}`, {
        signal: controller.signal,
      });
      if (!response.ok) {
        return buildFallbackRoute({
          from,
          to,
          profile: safeProfile,
          reason: `GraphHopper returned HTTP ${response.status}.`,
        });
      }
      const data = await response.json();
      const path = data?.paths?.[0];
      if (!path) {
        return buildFallbackRoute({
          from,
          to,
          profile: safeProfile,
          reason: 'GraphHopper returned no route for the given coordinates.',
        });
      }

      return {
        source: 'graphhopper',
        profile: safeProfile,
        distanceMeters: Math.round(path.distance),
        durationSeconds: Math.round(path.time / 1000),
        geometry: path.points,
        instructions: (path.instructions || []).map((step) => ({
          text: step.text,
          distanceMeters: Math.round(step.distance || 0),
          timeMs: step.time || 0,
        })),
        osmDirectionsUrl:
          `https://www.openstreetmap.org/directions?route=${from.lat},${from.lng};${to.lat},${to.lng}`,
      };
    } catch (err) {
      return buildFallbackRoute({
        from,
        to,
        profile: safeProfile,
        reason: `Could not reach GraphHopper (${err.message}).`,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  return { calculateRoute };
}
