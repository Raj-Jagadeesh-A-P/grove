import { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { CheckCircle2, XCircle, AlertTriangle } from 'lucide-react';
import { apiRequest } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import PartySubNav from '../components/PartySubNav.jsx';

export default function RsvpPage() {
  const { token: inviteToken, partyId } = useParams();
  const { getToken, profile } = useAuth();
  const navigate = useNavigate();

  const [status, setStatus] = useState('accepted');
  const [guestName, setGuestName] = useState(profile?.name || '');
  const [plusOnes, setPlusOnes] = useState(0);
  const [reason, setReason] = useState('');
  const [title, setTitle] = useState('Party RSVP');
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (inviteToken) {
      apiRequest(`/invitations/${inviteToken}`)
        .then((res) => {
          setTitle(res.invitation.title);
          setGuestName(res.rsvp?.guest_name || res.invitation.recipient_name);
          if (res.rsvp) {
            setStatus(res.rsvp.status);
            setPlusOnes(res.rsvp.plus_ones || 0);
            setReason(res.rsvp.reason || '');
          }
        })
        .catch((err) => setError(err.message));
    } else if (partyId) {
      getToken().then((t) =>
        apiRequest(`/parties/${partyId}`, { token: t })
          .then((res) => setTitle(res.party.title))
          .catch((err) => setError(err.message))
      );
    }
  }, [inviteToken, partyId, getToken]);

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSaved(false);
    try {
      const payload = {
        guestName: guestName.trim() || undefined,
        status,
        reason: reason.trim(),
        plusOnes: status === 'accepted' ? Number(plusOnes) : 0,
      };
      if (inviteToken) {
        await apiRequest(`/invitations/${inviteToken}/rsvp`, {
          method: 'POST',
          body: payload,
        });
      } else {
        const authToken = await getToken();
        await apiRequest(`/parties/${partyId}/rsvp`, {
          method: 'POST',
          token: authToken,
          body: payload,
        });
      }
      setSaved(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl">
      {partyId && <PartySubNav partyId={partyId} />}

      <div className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <h1 className="text-2xl font-bold tracking-tight">RSVP — {title}</h1>
        <p className="mt-1 text-sm text-stone-500">
          Accept, decline, or update your plans anytime — with or without a reason.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        {saved && (
          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
            Your RSVP status (<strong>{status}</strong>) has been saved and the host was notified.
            {inviteToken && (
              <Link to={`/invite/${inviteToken}`} className="ml-2 font-semibold underline">
                Back to invitation
              </Link>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Your Name</label>
            <input
              required
              value={guestName}
              onChange={(e) => setGuestName(e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            {[
              { id: 'accepted', label: 'Accept', icon: CheckCircle2, active: 'border-emerald-500 bg-emerald-50 text-emerald-900' },
              { id: 'declined', label: 'Decline', icon: XCircle, active: 'border-amber-500 bg-amber-50 text-amber-900' },
              { id: 'cancelled', label: 'Cancel Attendance', icon: AlertTriangle, active: 'border-rose-500 bg-rose-50 text-rose-900' },
            ].map(({ id, label, icon: Icon, active }) => (
              <button
                key={id}
                type="button"
                onClick={() => setStatus(id)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border p-4 text-sm font-semibold transition ${
                  status === id ? active : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {status === 'accepted' && (
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">Plus Ones</label>
              <input
                type="number"
                min={0}
                max={10}
                value={plusOnes}
                onChange={(e) => setPlusOnes(e.target.value)}
                className="w-32 rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">
              Note or Reason <span className="text-stone-400">(optional)</span>
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                status === 'accepted'
                  ? "Can't wait! Might arrive 15 mins late."
                  : 'Feel free to add a reason or leave blank.'
              }
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-medium text-stone-700"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-stone-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-60"
            >
              {submitting ? 'Saving…' : 'Submit RSVP'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
