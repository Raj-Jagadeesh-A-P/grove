import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { Copy, Check, Send, History } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDateTime, rsvpBadgeClasses } from '../lib/format.js';
import PartySubNav from '../components/PartySubNav.jsx';

export default function GuestListPage() {
  const { partyId } = useParams();
  const { getToken } = useAuth();
  const [party, setParty] = useState(null);
  const [isHost, setIsHost] = useState(false);
  const [invitations, setInvitations] = useState([]);
  const [rsvpData, setRsvpData] = useState({ counts: {}, rsvps: [], history: [] });
  const [inviteForm, setInviteForm] = useState({
    recipientName: '',
    recipientEmail: '',
    personalizedMessage: '',
  });
  const [copiedId, setCopiedId] = useState(null);
  const [error, setError] = useState(null);

  const loadAll = useCallback(async () => {
    try {
      const token = await getToken();
      const pRes = await apiRequest(`/parties/${partyId}`, { token });
      setParty(pRes.party);
      setIsHost(pRes.access?.isHost);
      if (pRes.access?.isHost) {
        const [invRes, rRes] = await Promise.all([
          apiRequest(`/parties/${partyId}/invitations`, { token }),
          apiRequest(`/parties/${partyId}/rsvps`, { token }),
        ]);
        setInvitations(invRes.invitations || []);
        setRsvpData(rRes);
      }
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [partyId, getToken]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleCreateInvite(e) {
    e.preventDefault();
    try {
      const token = await getToken();
      await apiRequest(`/parties/${partyId}/invitations`, {
        method: 'POST',
        token,
        body: inviteForm,
      });
      setInviteForm({ recipientName: '', recipientEmail: '', personalizedMessage: '' });
      loadAll();
    } catch (err) {
      setError(err.message);
    }
  }

  async function copyLink(inv) {
    const shareText = inv.personalized_message
      ? `${inv.personalized_message}\n${inv.inviteUrl}`
      : inv.inviteUrl;
    await navigator.clipboard.writeText(shareText);
    setCopiedId(inv.id);
    setTimeout(() => setCopiedId(null), 2000);
  }

  return (
    <div className="space-y-6">
      <PartySubNav partyId={partyId} />

      <div>
        <h1 className="text-3xl font-bold tracking-tight">{party?.title || 'Guests & RSVPs'}</h1>
        {party && (
          <p className="mt-1 text-sm text-stone-500">
            {formatDateTime(party.starts_at)} · {party.venue_name}, {party.venue_address}
          </p>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {!isHost ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-600">
          Only the party host can view the full guest list and generate invitation links. Use the
          tabs above to update your RSVP, check the menu, chat, or view photos.
        </div>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              { label: 'Accepted', val: rsvpData.counts?.accepted || 0, cls: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
              { label: 'Plus Ones', val: rsvpData.counts?.totalPlusOnes || 0, cls: 'text-sky-700 bg-sky-50 border-sky-200' },
              { label: 'Declined', val: rsvpData.counts?.declined || 0, cls: 'text-amber-700 bg-amber-50 border-amber-200' },
              { label: 'Cancelled', val: rsvpData.counts?.cancelled || 0, cls: 'text-rose-700 bg-rose-50 border-rose-200' },
            ].map(({ label, val, cls }) => (
              <div key={label} className={`rounded-2xl border p-4 ${cls}`}>
                <p className="text-xs font-medium uppercase tracking-wide">{label}</p>
                <p className="mt-1 text-3xl font-bold">{val}</p>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <section className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
              <h2 className="text-lg font-semibold">Send Personalized Invitation</h2>
              <form onSubmit={handleCreateInvite} className="space-y-3">
                <input
                  required
                  value={inviteForm.recipientName}
                  onChange={(e) => setInviteForm((f) => ({ ...f, recipientName: e.target.value }))}
                  placeholder="Guest name *"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                />
                <input
                  type="email"
                  value={inviteForm.recipientEmail}
                  onChange={(e) => setInviteForm((f) => ({ ...f, recipientEmail: e.target.value }))}
                  placeholder="Guest email (optional)"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                />
                <textarea
                  rows={2}
                  value={inviteForm.personalizedMessage}
                  onChange={(e) =>
                    setInviteForm((f) => ({ ...f, personalizedMessage: e.target.value }))
                  }
                  placeholder="Hey! Would love for you to join us this Saturday…"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600"
                >
                  <Send className="h-4 w-4" />
                  Generate Invite Link
                </button>
              </form>

              <div className="space-y-2.5 pt-2">
                <h3 className="text-sm font-semibold text-stone-700">
                  Generated Invitations ({invitations.length})
                </h3>
                {invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-stone-900">{inv.recipient_name}</p>
                        <p className="text-xs text-stone-500">
                          Invite: {inv.status}
                          {inv.rsvp_status ? ` · RSVP: ${inv.rsvp_status}` : ''}
                        </p>
                      </div>
                      <button
                        onClick={() => copyLink(inv)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-stone-100"
                      >
                        {copiedId === inv.id ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-600" /> Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" /> Copy link
                          </>
                        )}
                      </button>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-stone-500">{inv.inviteUrl}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="space-y-6">
              <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
                <h2 className="text-lg font-semibold">RSVPs ({rsvpData.rsvps.length})</h2>
                {rsvpData.rsvps.length === 0 ? (
                  <p className="text-sm text-stone-500">No responses yet.</p>
                ) : (
                  <div className="space-y-2">
                    {rsvpData.rsvps.map((r) => (
                      <div key={r.id} className="rounded-xl border border-stone-200 p-3 text-sm">
                        <div className="flex items-center justify-between">
                          <span className="font-semibold">{r.guest_name}</span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize ${rsvpBadgeClasses(r.status)}`}
                          >
                            {r.status}
                            {r.status === 'accepted' && r.plus_ones > 0 ? ` (+${r.plus_ones})` : ''}
                          </span>
                        </div>
                        {r.reason && <p className="mt-1 text-xs text-stone-600">“{r.reason}”</p>}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
                <h2 className="flex items-center gap-2 text-lg font-semibold">
                  <History className="h-5 w-5 text-stone-500" />
                  RSVP History
                </h2>
                {rsvpData.history.length === 0 ? (
                  <p className="text-sm text-stone-500">No RSVP activity logged yet.</p>
                ) : (
                  <div className="max-h-64 space-y-2 overflow-y-auto text-xs">
                    {rsvpData.history.map((h) => (
                      <div key={h.id} className="rounded-lg bg-stone-50 p-2.5">
                        <span className="font-semibold">{h.changed_by_name}</span>{' '}
                        {h.previous_status ? `changed ${h.previous_status} → ` : 'responded '}
                        <span className="font-semibold capitalize">{h.new_status}</span>
                        {h.reason && <span className="text-stone-600"> — “{h.reason}”</span>}
                        <p className="mt-0.5 text-[11px] text-stone-400">
                          {formatDateTime(h.changed_at)}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
