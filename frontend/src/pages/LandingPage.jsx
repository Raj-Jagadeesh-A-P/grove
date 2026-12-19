import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PartyPopper,
  Link2,
  UtensilsCrossed,
  MapPin,
  MessageSquare,
  Images,
  Search,
  Calendar,
} from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDateTime } from '../lib/format.js';

const FEATURES = [
  { icon: Link2, title: 'Easy Link Invitations', desc: 'Share a personalized link guests can open and RSVP to right in their browser.' },
  { icon: UtensilsCrossed, title: 'Menus & Allergies', desc: 'Share what you are serving and collect guest allergies, dislikes, and favorites.' },
  { icon: MapPin, title: 'Maps & Directions', desc: 'Drop a pin on the venue and help guests find the quickest way there.' },
  { icon: MessageSquare, title: 'Private Party Chat', desc: 'Keep invited guests in the loop in one place—no messy group chats needed.' },
  { icon: Images, title: 'Shared Photo Gallery', desc: 'A private album where guests can upload and relive every moment together.' },
  { icon: PartyPopper, title: 'RSVP & Change Alerts', desc: 'Get instant updates when guests accept, decline, or change their plans.' },
];

export default function LandingPage() {
  const { authenticated, login, register } = useAuth();
  const [query, setQuery] = useState('');
  const [publicParties, setPublicParties] = useState([]);
  const [searchResults, setSearchResults] = useState(null);

  useEffect(() => {
    apiRequest('/parties/public')
      .then((d) => setPublicParties(d?.parties || []))
      .catch(() => setPublicParties([]));
  }, []);

  async function handleSearch(e) {
    e.preventDefault();
    if (!query.trim()) {
      setSearchResults(null);
      return;
    }
    try {
      const data = await apiRequest(`/search?q=${encodeURIComponent(query.trim())}`);
      setSearchResults(data.parties || []);
    } catch {
      setSearchResults([]);
    }
  }

  return (
    <div className="space-y-14">
      <section className="rounded-3xl bg-gradient-to-br from-amber-500 via-orange-500 to-rose-500 px-6 py-14 text-white shadow-lg sm:px-12 sm:py-20">
        <div className="max-w-2xl space-y-5">
          <span className="inline-flex items-center rounded-full bg-white/20 px-3 py-1 text-xs font-medium backdrop-blur">
            Plan Together · Celebrate Easily
          </span>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Host unforgettable parties, minus the stress.
          </h1>
          <p className="text-base text-white/90 sm:text-lg">
            Send personalized invites, collect RSVPs and food preferences, share venue directions,
            chat with your guests, and keep every party photo in one private place.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            {authenticated ? (
              <>
                <Link
                  to="/parties/new"
                  className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-stone-900 shadow hover:bg-stone-100"
                >
                  Create a Party
                </Link>
                <Link
                  to="/dashboard"
                  className="rounded-xl border border-white/40 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur hover:bg-white/20"
                >
                  Open Dashboard
                </Link>
              </>
            ) : (
              <>
                <button
                  onClick={() => register()}
                  className="rounded-xl bg-white px-5 py-3 text-sm font-semibold text-stone-900 shadow hover:bg-stone-100"
                >
                  Create Free Account
                </button>
                <button
                  onClick={() => login()}
                  className="rounded-xl border border-white/40 bg-white/10 px-5 py-3 text-sm font-semibold text-white backdrop-blur hover:bg-white/20"
                >
                  Sign In
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ icon: Icon, title, desc }) => (
          <div
            key={title}
            className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs transition hover:shadow-sm"
          >
            <span className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Icon className="h-5 w-5" />
            </span>
            <h3 className="font-semibold text-stone-900">{title}</h3>
            <p className="mt-1 text-sm text-stone-600">{desc}</p>
          </div>
        ))}
      </section>

      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-xl font-semibold">Discover Public Parties</h2>
            <p className="text-sm text-stone-500">Browse upcoming public gatherings near you.</p>
          </div>
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-stone-400" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search parties or venues…"
                className="w-60 rounded-xl border border-stone-200 bg-white py-2 pl-9 pr-3 text-sm focus:border-amber-500 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800"
            >
              Search
            </button>
          </form>
        </div>

        {(searchResults ?? publicParties).length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-500">
            No public parties found yet. Sign in to host the first one!
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(searchResults ?? publicParties).map((party) => (
              <Link
                key={party.id}
                to={`/parties/${party.id}/map`}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs transition hover:border-amber-400"
              >
                <h3 className="font-semibold text-stone-900">{party.title}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-stone-600">{party.description}</p>
                <div className="mt-3 space-y-1 text-xs text-stone-500">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5" />
                    <span>{formatDateTime(party.starts_at)}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5" />
                    <span>{party.venue_name}</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
