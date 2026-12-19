import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Navigation, LocateFixed, ExternalLink, AlertCircle } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDistance, formatDuration } from '../lib/format.js';
import { RouteMap } from '../components/MapComponents.jsx';
import PartySubNav from '../components/PartySubNav.jsx';

export default function LocationMapPage() {
  const { partyId } = useParams();
  const { getToken, authenticated } = useAuth();
  const [party, setParty] = useState(null);
  const [userLocation, setUserLocation] = useState(null);
  const [profile, setProfile] = useState('car');
  const [route, setRoute] = useState(null);
  const [error, setError] = useState(null);
  const [loadingRoute, setLoadingRoute] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const token = authenticated ? await getToken() : null;
        const res = await apiRequest(`/parties/${partyId}`, { token });
        setParty(res.party);
      } catch (err) {
        setError(err.message);
      }
    })();
  }, [partyId, authenticated, getToken]);

  function locateMe() {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported by your browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLocation({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setError(null);
      },
      (err) => setError(`Could not get location: ${err.message}`),
      { enableHighAccuracy: true, timeout: 10_000 }
    );
  }

  async function findRoute() {
    if (!userLocation) {
      setError('Click "Use My Location" first so we can calculate a route.');
      return;
    }
    setLoadingRoute(true);
    setError(null);
    try {
      const token = authenticated ? await getToken() : null;
      const res = await apiRequest(`/parties/${partyId}/route`, {
        method: 'POST',
        token,
        body: {
          fromLat: userLocation.lat,
          fromLng: userLocation.lng,
          profile,
        },
      });
      setRoute(res.route);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingRoute(false);
    }
  }

  const venue =
    party?.latitude != null && party?.longitude != null
      ? {
          venueName: party.venue_name,
          venueAddress: party.venue_address,
          lat: Number(party.latitude),
          lng: Number(party.longitude),
        }
      : null;

  return (
    <div className="space-y-6">
      {authenticated && <PartySubNav partyId={partyId} />}

      <div>
        <h1 className="text-3xl font-bold tracking-tight">
          {party?.venue_name || 'Party Location & Directions'}
        </h1>
        {party && <p className="mt-1 text-sm text-stone-500">{party.venue_address}</p>}
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white p-4">
        <button
          onClick={locateMe}
          className="inline-flex items-center gap-2 rounded-xl border border-stone-300 px-3.5 py-2 text-sm font-medium hover:bg-stone-50"
        >
          <LocateFixed className="h-4 w-4 text-amber-600" />
          Use My Location
        </button>

        <select
          value={profile}
          onChange={(e) => setProfile(e.target.value)}
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
        >
          <option value="car">By Car</option>
          <option value="bike">By Bike</option>
          <option value="foot">Walking</option>
        </select>

        <button
          onClick={findRoute}
          disabled={loadingRoute || !venue}
          className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-60"
        >
          <Navigation className="h-4 w-4" />
          {loadingRoute ? 'Calculating…' : 'Find Route'}
        </button>

        {userLocation && (
          <span className="text-xs text-stone-500">
            Origin: {userLocation.lat}, {userLocation.lng}
          </span>
        )}
      </div>

      <RouteMap venue={venue} userLocation={userLocation} routeGeometry={route?.geometry} />

      {route && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">
                Route ({formatDistance(route.distanceMeters)} · {formatDuration(route.durationSeconds)})
              </h2>
              <p className="text-xs text-stone-500">
                {route.source === 'graphhopper' ? 'Suggested route' : 'Estimated direct distance'}
              </p>
            </div>
            {route.osmDirectionsUrl && (
              <a
                href={route.osmDirectionsUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-3 py-2 text-xs font-medium hover:bg-stone-50"
              >
                Get Turn-by-Turn Directions <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>

          {route.fallbackReason && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
              Live road routing is temporarily unavailable — showing an estimated direct route.
              Use <strong>Get Turn-by-Turn Directions</strong> above for full navigation.
            </div>
          )}

          {route.instructions?.length > 0 && (
            <ol className="space-y-1.5 text-sm text-stone-700 list-decimal list-inside">
              {route.instructions.map((step, idx) => (
                <li key={idx}>
                  {step.text}{' '}
                  {step.distanceMeters > 0 && (
                    <span className="text-xs text-stone-400">({formatDistance(step.distanceMeters)})</span>
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </div>
  );
}
