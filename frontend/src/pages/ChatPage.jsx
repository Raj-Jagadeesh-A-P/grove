import { useEffect, useState, useCallback, useRef } from 'react';
import { useParams } from 'react-router-dom';
import { Send } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDateTime } from '../lib/format.js';
import PartySubNav from '../components/PartySubNav.jsx';

export default function ChatPage() {
  const { partyId } = useParams();
  const { getToken } = useAuth();
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState(null);
  const bottomRef = useRef(null);

  const loadMessages = useCallback(async () => {
    try {
      const token = await getToken();
      const res = await apiRequest(`/parties/${partyId}/chat`, { token });
      setMessages(res.messages || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [partyId, getToken]);

  useEffect(() => {
    loadMessages();
    // Lightweight polling keeps Knative Serving fully scale-to-zero friendly
    const id = setInterval(loadMessages, 5000);
    return () => clearInterval(id);
  }, [loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function sendMessage(e) {
    e.preventDefault();
    if (!draft.trim()) return;
    try {
      const token = await getToken();
      const res = await apiRequest(`/parties/${partyId}/chat`, {
        method: 'POST',
        token,
        body: { body: draft.trim() },
      });
      setMessages((prev) => [...prev, res.message]);
      setDraft('');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <PartySubNav partyId={partyId} />
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Party Chat</h1>
        <p className="text-sm text-stone-500">Only invited guests and the host can see this conversation.</p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="flex h-[520px] flex-col rounded-3xl border border-stone-200 bg-white shadow-sm overflow-hidden">
        <div className="flex-1 space-y-3 overflow-y-auto p-5">
          {messages.length === 0 ? (
            <div className="flex h-full items-center justify-center text-sm text-stone-400">
              No messages yet. Say hello to the group!
            </div>
          ) : (
            messages.map((m) => (
              <div key={m.id} className="rounded-2xl bg-stone-50 px-4 py-3 text-sm border border-stone-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-stone-900">{m.sender_name}</span>
                  <span className="text-[11px] text-stone-400">{formatDateTime(m.created_at)}</span>
                </div>
                <p className="mt-1 text-stone-700 whitespace-pre-wrap">{m.body}</p>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        <form onSubmit={sendMessage} className="flex gap-2 border-t border-stone-200 bg-stone-50 p-4">
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Write a message to the party…"
            className="flex-1 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
          >
            <Send className="h-4 w-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
