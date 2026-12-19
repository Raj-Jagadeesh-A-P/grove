import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { Plus, Trash2, AlertTriangle } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { apiRequest } from '../lib/api.js';
import PartySubNav from '../components/PartySubNav.jsx';

export default function MenuPreferencesPage() {
  const { partyId } = useParams();
  const { getToken } = useAuth();
  const [isHost, setIsHost] = useState(false);
  const [menu, setMenu] = useState([]);
  const [summary, setSummary] = useState({ allergies: [], dislikes: [], likes: [], dietary: [] });
  const [itemForm, setItemForm] = useState({ title: '', category: 'main', description: '', tags: '' });
  const [prefForm, setPrefForm] = useState({ prefType: 'allergy', item: '', notes: '' });
  const [error, setError] = useState(null);

  const loadData = useCallback(async () => {
    try {
      const token = await getToken();
      const [pRes, mRes] = await Promise.all([
        apiRequest(`/parties/${partyId}`, { token }),
        apiRequest(`/parties/${partyId}/menu`, { token }),
      ]);
      setIsHost(Boolean(pRes.access?.isHost));
      setMenu(mRes.items || []);
      setSummary(mRes.summary || { allergies: [], dislikes: [], likes: [], dietary: [] });
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [partyId, getToken]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function addMenuItem(e) {
    e.preventDefault();
    const token = await getToken();
    await apiRequest(`/parties/${partyId}/menu`, {
      method: 'POST',
      token,
      body: {
        title: itemForm.title,
        category: itemForm.category,
        description: itemForm.description,
        dietaryTags: itemForm.tags
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
      },
    });
    setItemForm({ title: '', category: 'main', description: '', tags: '' });
    loadData();
  }

  async function removeMenuItem(itemId) {
    const token = await getToken();
    await apiRequest(`/parties/${partyId}/menu/${itemId}`, { method: 'DELETE', token });
    loadData();
  }

  async function addPreference(e) {
    e.preventDefault();
    const token = await getToken();
    await apiRequest(`/parties/${partyId}/food-preferences`, {
      method: 'POST',
      token,
      body: prefForm,
    });
    setPrefForm({ prefType: 'allergy', item: '', notes: '' });
    loadData();
  }

  return (
    <div className="space-y-6">
      <PartySubNav partyId={partyId} />
      <h1 className="text-3xl font-bold tracking-tight">Menu &amp; Food Preferences</h1>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
          <h2 className="text-lg font-semibold">Party Menu</h2>

          {isHost && (
            <form onSubmit={addMenuItem} className="space-y-2.5 rounded-xl bg-stone-50 p-4">
              <div className="grid gap-2 sm:grid-cols-3">
                <input
                  required
                  value={itemForm.title}
                  onChange={(e) => setItemForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="Dish name"
                  className="sm:col-span-2 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                />
                <select
                  value={itemForm.category}
                  onChange={(e) => setItemForm((f) => ({ ...f, category: e.target.value }))}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="appetizer">Appetizer</option>
                  <option value="main">Main</option>
                  <option value="side">Side</option>
                  <option value="dessert">Dessert</option>
                  <option value="drink">Drink</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <input
                value={itemForm.description}
                onChange={(e) => setItemForm((f) => ({ ...f, description: e.target.value }))}
                placeholder="Description or ingredients"
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              />
              <input
                value={itemForm.tags}
                onChange={(e) => setItemForm((f) => ({ ...f, tags: e.target.value }))}
                placeholder="Tags (comma-separated: vegan, nut-free, spicy)"
                className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 py-2 text-sm font-semibold text-white hover:bg-amber-600"
              >
                <Plus className="h-4 w-4" />
                Add Menu Item
              </button>
            </form>
          )}

          {menu.length === 0 ? (
            <p className="text-sm text-stone-500">No menu items yet.</p>
          ) : (
            <div className="space-y-2.5">
              {menu.map((item) => (
                <div key={item.id} className="flex items-start justify-between rounded-xl border border-stone-200 p-3.5">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-stone-900">{item.title}</span>
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] capitalize text-stone-600">
                        {item.category}
                      </span>
                    </div>
                    {item.description && <p className="mt-1 text-xs text-stone-600">{item.description}</p>}
                    {item.dietary_tags?.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {item.dietary_tags.map((tag) => (
                          <span key={tag} className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {isHost && (
                    <button
                      onClick={() => removeMenuItem(item.id)}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="space-y-6">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
            <h2 className="text-lg font-semibold">Add Food Preference</h2>
            <form onSubmit={addPreference} className="space-y-2.5">
              <select
                value={prefForm.prefType}
                onChange={(e) => setPrefForm((f) => ({ ...f, prefType: e.target.value }))}
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              >
                <option value="allergy">Allergy / Avoid strictly</option>
                <option value="dislike">Dislike</option>
                <option value="like">Would love to eat</option>
                <option value="dietary">Dietary preference</option>
              </select>
              <input
                required
                value={prefForm.item}
                onChange={(e) => setPrefForm((f) => ({ ...f, item: e.target.value }))}
                placeholder="Item (e.g., Shellfish, Cilantro, Biryani)"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <input
                value={prefForm.notes}
                onChange={(e) => setPrefForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Optional note"
                className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="w-full rounded-xl bg-stone-900 py-2 text-sm font-semibold text-white hover:bg-stone-800"
              >
                Save Preference
              </button>
            </form>
          </div>

          <div className="rounded-2xl border border-stone-200 bg-white p-6 space-y-4">
            <h2 className="text-lg font-semibold">Guest Preference Summary</h2>
            {[
              { title: 'Allergies & Avoid', data: summary.allergies, cls: 'bg-rose-50 border-rose-200 text-rose-900', icon: true },
              { title: 'Dietary Needs', data: summary.dietary, cls: 'bg-sky-50 border-sky-200 text-sky-900' },
              { title: 'Dislikes', data: summary.dislikes, cls: 'bg-amber-50 border-amber-200 text-amber-900' },
              { title: 'Would Love to Eat', data: summary.likes, cls: 'bg-emerald-50 border-emerald-200 text-emerald-900' },
            ].map(({ title, data, cls, icon }) => (
              <div key={title} className="space-y-1.5">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-stone-500">
                  {icon && <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />}
                  {title}
                </h3>
                {data.length === 0 ? (
                  <p className="text-xs text-stone-400">None reported</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {data.map((entry) => (
                      <span
                        key={entry.item}
                        className={`rounded-full border px-3 py-1 text-xs font-medium ${cls}`}
                        title={entry.guests.join(', ')}
                      >
                        {entry.item} ({entry.count})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
