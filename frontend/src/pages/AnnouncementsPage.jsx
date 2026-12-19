import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { Megaphone, Plus } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDateTime } from '../lib/format.js';
import PartySubNav from '../components/PartySubNav.jsx';

export default function AnnouncementsPage() {
  const { partyId } = useParams();
  const { getToken } = useAuth();
  const [isHost, setIsHost] = useState(false);
  const [announcements, setAnnouncements] = useState([]);
  const [form, setForm] = useState({ title: '', body: '' });
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const token = await getToken();
      const [pRes, aRes] = await Promise.all([
        apiRequest(`/parties/${partyId}`, { token }),
        apiRequest(`/parties/${partyId}/announcements`, { token }),
      ]);
      setIsHost(Boolean(pRes.access?.isHost));
      setAnnouncements(aRes.announcements || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [partyId, getToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function handlePost(e) {
    e.preventDefault();
    try {
      const token = await getToken();
      await apiRequest(`/parties/${partyId}/announcements`, {
        method: 'POST',
        token,
        body: form,
      });
      setForm({ title: '', body: '' });
      loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <PartySubNav partyId={partyId} />
      <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
        <Megaphone className="h-7 w-7 text-amber-600" />
        Party Announcements
      </h1>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {isHost && (
        <form onSubmit={handlePost} className="rounded-2xl border border-stone-200 bg-white p-6 space-y-3">
          <h2 className="text-lg font-semibold">Post an Update</h2>
          <input
            required
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            placeholder="Headline (e.g., Parking tip or time change)"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
          />
          <textarea
            required
            rows={3}
            value={form.body}
            onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
            placeholder="Share details with all invited guests…"
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600"
          >
            <Plus className="h-4 w-4" />
            Publish Announcement
          </button>
        </form>
      )}

      <div className="space-y-3">
        {announcements.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
            No announcements posted yet.
          </div>
        ) : (
          announcements.map((a) => (
            <article key={a.id} className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-semibold text-stone-900">{a.title}</h3>
                <span className="text-xs text-stone-400">{formatDateTime(a.created_at)}</span>
              </div>
              <p className="mt-2 whitespace-pre-line text-sm text-stone-700">{a.body}</p>
              {a.author_name && (
                <p className="mt-3 text-xs text-stone-500">Posted by {a.author_name}</p>
              )}
            </article>
          ))
        )}
      </div>
    </div>
  );
}
