import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth.jsx';
import { apiRequest } from '../lib/api.js';
import { LocationPickerMap } from '../components/MapComponents.jsx';

export default function CreatePartyPage() {
  const { getToken } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    title: '',
    description: '',
    startsAt: '',
    endsAt: '',
    venueName: '',
    venueAddress: '',
    dressCode: '',
    isPublic: false,
    latitude: 12.9716,
    longitude: 77.5946,
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  function update(field, value) {
    setForm((prev) => ({ ...prev, [field]: value }));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const token = await getToken();
      const res = await apiRequest('/parties', {
        method: 'POST',
        token,
        body: {
          ...form,
          startsAt: new Date(form.startsAt).toISOString(),
          endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
        },
      });
      navigate(`/parties/${res.party.id}/guests`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Host a Party</h1>
        <p className="text-sm text-stone-500">
          Fill in the details and click the map to pin your exact venue location.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {error}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-stone-700 mb-1">Party Title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => update('title', e.target.value)}
              placeholder="Rooftop Birthday Dinner"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-stone-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => update('description', e.target.value)}
              placeholder="Music, homemade pizza, board games, and sunset views!"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Starts At *</label>
            <input
              required
              type="datetime-local"
              value={form.startsAt}
              onChange={(e) => update('startsAt', e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Ends At</label>
            <input
              type="datetime-local"
              value={form.endsAt}
              onChange={(e) => update('endsAt', e.target.value)}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Venue Name *</label>
            <input
              required
              value={form.venueName}
              onChange={(e) => update('venueName', e.target.value)}
              placeholder="Sky Deck Terrace"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">Dress Code</label>
            <input
              value={form.dressCode}
              onChange={(e) => update('dressCode', e.target.value)}
              placeholder="Casual / Festive"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-sm font-medium text-stone-700 mb-1">Venue Address *</label>
            <input
              required
              value={form.venueAddress}
              onChange={(e) => update('venueAddress', e.target.value)}
              placeholder="42 MG Road, Indiranagar"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-sm font-medium text-stone-700">Pin Location on Map</label>
            <span className="text-xs text-stone-500">
              Lat: {form.latitude}, Lng: {form.longitude}
            </span>
          </div>
          <LocationPickerMap
            value={{ lat: form.latitude, lng: form.longitude }}
            onChange={({ lat, lng }) => setForm((prev) => ({ ...prev, latitude: lat, longitude: lng }))}
          />
        </div>

        <label className="flex items-center gap-2 text-sm text-stone-700">
          <input
            type="checkbox"
            checked={form.isPublic}
            onChange={(e) => update('isPublic', e.target.checked)}
            className="h-4 w-4 rounded border-stone-300 text-amber-500"
          />
          List this party publicly in search results
        </label>

        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-amber-600 disabled:opacity-60"
          >
            {submitting ? 'Creating…' : 'Create Party'}
          </button>
        </div>
      </form>
    </div>
  );
}
