import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Calendar, MapPin, UtensilsCrossed, Megaphone, CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { formatDateTime, rsvpBadgeClasses } from '../lib/format.js';
import { RouteMap } from '../components/MapComponents.jsx';

export default function InvitationPage() {
  const { token } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [pref, setPref] = useState({ prefType: 'allergy', item: '', notes: '' });
  const [statusMsg, setStatusMsg] = useState('');

  const loadInvite = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest(`/invitations/${token}`);
      setData(res);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    loadInvite();
  }, [loadInvite]);

  async function submitPref(e) {
    e.preventDefault();
    if (!pref.item.trim()) return;
    await apiRequest(`/invitations/${token}/food-preferences`, {
      method: 'POST',
      body: pref,
    });
    setPref({ prefType: 'allergy', item: '', notes: '' });
    setStatusMsg('Saved your food preference!');
    loadInvite();
  }

  if (loading) {
    return <div className="py-20 text-center text-stone-500">Opening your invitation…</div>;
  }

  if (error || !data?.invitation) {
    return (
      <div className="mx-auto max-w-lg rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center">
        <h1 className="text-xl font-bold text-rose-900">Invitation Unavailable</h1>
        <p className="mt-2 text-sm text-rose-700">{error || 'This invite link is invalid.'}</p>
      </div>
    );
  }

  const { invitation, rsvp, menu, foodPreferences, announcements } = data;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-3xl bg-gradient-to-br from-amber-500 to-rose-500 p-8 text-white shadow-lg">
        <p className="text-xs font-semibold uppercase tracking-wider text-white/80">
          Personal Invitation for {invitation.recipient_name}
        </p>
        <h1 className="mt-2 text-3xl font-bold sm:text-4xl">{invitation.title}</h1>
        <p className="mt-1 text-sm text-white/90">Hosted by {invitation.host_name}</p>
        {invitation.personalized_message && (
          <blockquote className="mt-4 rounded-2xl bg-white/15 p-4 text-sm italic backdrop-blur">
            “{invitation.personalized_message}”
          </blockquote>
        )}

        <div className="mt-6 flex flex-wrap gap-3 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1">
            <Calendar className="h-4 w-4" />
            {formatDateTime(invitation.starts_at)}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1">
            <MapPin className="h-4 w-4" />
            {invitation.venue_name}
          </span>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            to={`/invite/${token}/rsvp`}
            className="rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-stone-900 shadow hover:bg-stone-100"
          >
            {rsvp ? 'Update RSVP / Cancel' : 'Respond to RSVP'}
          </Link>
          {rsvp && (
            <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold capitalize ${rsvpBadgeClasses(rsvp.status)}`}>
              {rsvp.status === 'accepted' && <CheckCircle2 className="h-3.5 w-3.5" />}
              {rsvp.status === 'declined' && <XCircle className="h-3.5 w-3.5" />}
              {rsvp.status === 'cancelled' && <AlertTriangle className="h-3.5 w-3.5" />}
              Current RSVP: {rsvp.status}
            </span>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
        <h2 className="text-lg font-semibold">About the Party</h2>
        <p className="text-sm text-stone-700 whitespace-pre-line">
          {invitation.description || 'Come celebrate together!'}
        </p>
        <p className="text-xs text-stone-500">
          <strong>Address:</strong> {invitation.venue_address}
          {invitation.dress_code ? ` · Dress code: ${invitation.dress_code}` : ''}
        </p>
      </div>

      {invitation.latitude != null && invitation.longitude != null && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">Venue Map</h2>
            <Link
              to={`/parties/${invitation.party_id}/map`}
              className="text-sm font-medium text-amber-700 hover:underline"
            >
              Find Route from My Location →
            </Link>
          </div>
          <RouteMap
            venue={{
              venueName: invitation.venue_name,
              venueAddress: invitation.venue_address,
              lat: invitation.latitude,
              lng: invitation.longitude,
            }}
            heightClass="h-64"
          />
        </div>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <UtensilsCrossed className="h-5 w-5 text-amber-600" />
            Menu
          </h2>
          {menu.length === 0 ? (
            <p className="text-sm text-stone-500">The host hasn&apos;t posted the menu yet.</p>
          ) : (
            <ul className="space-y-2.5 text-sm">
              {menu.map((item) => (
                <li key={item.id} className="rounded-xl border border-stone-100 bg-stone-50 p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-stone-900">{item.title}</span>
                    <span className="text-xs capitalize text-stone-500">{item.category}</span>
                  </div>
                  {item.description && <p className="mt-1 text-xs text-stone-600">{item.description}</p>}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="text-lg font-semibold">Share Your Allergies &amp; Cravings</h2>
          <form onSubmit={submitPref} className="space-y-2.5">
            <select
              value={pref.prefType}
              onChange={(e) => setPref((p) => ({ ...p, prefType: e.target.value }))}
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            >
              <option value="allergy">Allergy / Avoid strictly</option>
              <option value="dislike">Dislike</option>
              <option value="like">Would love to eat</option>
              <option value="dietary">Dietary preference (Vegan, Halal, etc.)</option>
            </select>
            <input
              required
              value={pref.item}
              onChange={(e) => setPref((p) => ({ ...p, item: e.target.value }))}
              placeholder="e.g., Peanuts, Vegan tacos, Cheesecake"
              className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="w-full rounded-xl bg-stone-900 py-2 text-sm font-semibold text-white hover:bg-stone-800"
            >
              Save Food Preference
            </button>
          </form>
          {statusMsg && <p className="text-xs font-medium text-emerald-700">{statusMsg}</p>}
          {foodPreferences.length > 0 && (
            <div className="space-y-1.5 pt-2">
              {foodPreferences.map((fp) => (
                <div key={fp.id} className="flex items-center justify-between rounded-lg bg-stone-50 px-3 py-1.5 text-xs">
                  <span>{fp.item}</span>
                  <span className="capitalize text-stone-500">{fp.pref_type}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {announcements.length > 0 && (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Megaphone className="h-5 w-5 text-amber-600" />
            Host Updates
          </h2>
          {announcements.map((a) => (
            <div key={a.id} className="rounded-xl bg-amber-50/60 p-4 text-sm">
              <p className="font-semibold text-stone-900">{a.title}</p>
              <p className="mt-1 text-stone-700">{a.body}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
