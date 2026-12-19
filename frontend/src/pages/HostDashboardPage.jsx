import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Calendar, MapPin, Bell, Users, Search } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDateTime } from '../lib/format.js';

export default function HostDashboardPage() {
  const { getToken, profile } = useAuth();
  const [parties, setParties] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const token = await getToken();
      const [pRes, nRes] = await Promise.all([
        apiRequest('/parties', { token }),
        apiRequest('/notifications', { token }),
      ]);
      setParties(pRes.parties || []);
      setNotifications(nRes.notifications || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function markRead(id) {
    try {
      const token = await getToken();
      await apiRequest(`/notifications/${id}/read`, { method: 'POST', token });
      setNotifications((prev) =>
        prev.map((n) => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n))
      );
    } catch {
      // ignore
    }
  }

  async function handleSearch(e) {
    e.preventDefault();
    if (!query.trim()) {
      setSearchResults(null);
      return;
    }
    const token = await getToken();
    const res = await apiRequest(`/search?q=${encodeURIComponent(query.trim())}`, { token });
    setSearchResults(res);
  }

  const unreadCount = notifications.filter((n) => !n.read_at).length;

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Welcome, {profile?.name}</h1>
          <p className="text-sm text-stone-500">Manage your hosted parties, invites, and RSVP alerts.</p>
        </div>
        <Link
          to="/parties/new"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-amber-600"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Host New Party</span>
        </Link>
      </div>

      <form onSubmit={handleSearch} className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search your parties, guests, or announcements…"
            className="w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-9 pr-3 text-sm focus:border-amber-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-stone-800"
        >
          Search
        </button>
      </form>

      {searchResults && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-stone-900">
              Search results for “{searchResults.query}”
            </h2>
            <button
              onClick={() => setSearchResults(null)}
              className="text-xs font-medium text-stone-600 hover:underline"
            >
              Clear
            </button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 text-sm">
            <div>
              <p className="font-medium text-stone-700 mb-1">Parties ({searchResults.parties.length})</p>
              {searchResults.parties.map((p) => (
                <Link key={p.id} to={`/parties/${p.id}/guests`} className="block text-amber-800 hover:underline">
                  {p.title}
                </Link>
              ))}
            </div>
            <div>
              <p className="font-medium text-stone-700 mb-1">Guests ({searchResults.guests.length})</p>
              {searchResults.guests.map((g) => (
                <div key={g.id} className="text-stone-700">
                  {g.guest_name} — <span className="capitalize">{g.status}</span>
                </div>
              ))}
            </div>
            <div>
              <p className="font-medium text-stone-700 mb-1">
                Announcements ({searchResults.announcements.length})
              </p>
              {searchResults.announcements.map((a) => (
                <Link
                  key={a.id}
                  to={`/parties/${a.party_id}/announcements`}
                  className="block text-amber-800 hover:underline"
                >
                  {a.title}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="lg:col-span-2 space-y-4">
          <h2 className="text-lg font-semibold">Your Parties</h2>
          {loading ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
              Loading parties…
            </div>
          ) : parties.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center space-y-3">
              <p className="text-sm text-stone-600">You haven&apos;t hosted or joined any parties yet.</p>
              <Link
                to="/parties/new"
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600"
              >
                <PlusCircle className="h-4 w-4" />
                Create your first party
              </Link>
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {parties.map((party) => (
                <Link
                  key={party.id}
                  to={`/parties/${party.id}/guests`}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-xs transition hover:border-amber-400"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-stone-900">{party.title}</h3>
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium capitalize text-stone-700">
                        {party.my_role}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-stone-600">{party.description}</p>
                  </div>
                  <div className="mt-4 space-y-1.5 text-xs text-stone-500">
                    <div className="flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{formatDateTime(party.starts_at)}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      <span>{party.venue_name}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-emerald-700 font-medium">
                      <Users className="h-3.5 w-3.5" />
                      <span>
                        {party.accepted_count} accepted · {party.invitation_count} invited
                      </span>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-semibold">
              <Bell className="h-5 w-5 text-amber-600" />
              Notifications
              {unreadCount > 0 && (
                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-xs font-semibold text-white">
                  {unreadCount}
                </span>
              )}
            </h2>
          </div>

          <div className="space-y-2.5">
            {notifications.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-500">
                No notifications yet.
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`rounded-2xl border p-4 text-sm transition ${
                    n.read_at
                      ? 'border-stone-200 bg-white text-stone-600'
                      : 'border-amber-300 bg-amber-50 text-stone-900'
                  }`}
                >
                  <p className="font-semibold">{n.title}</p>
                  <p className="mt-1 text-xs">{n.message}</p>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-stone-500">
                    <span>{formatDateTime(n.created_at)}</span>
                    {!n.read_at && (
                      <button
                        onClick={() => markRead(n.id)}
                        className="font-medium text-amber-700 hover:underline"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
