import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { Upload, Trash2 } from 'lucide-react';
import { useAuth } from '../lib/auth.jsx';
import { apiRequest } from '../lib/api.js';
import { formatDateTime } from '../lib/format.js';
import PartySubNav from '../components/PartySubNav.jsx';

function AuthorizedPhoto({ url, token, alt, className }) {
  const [src, setSrc] = useState(null);

  useEffect(() => {
    let objectUrl = null;
    let cancelled = false;
    fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [url, token]);

  if (!src) {
    return <div className={`animate-pulse bg-stone-200 ${className}`} />;
  }
  return <img src={src} alt={alt} className={className} />;
}

export default function GalleryPage() {
  const { partyId } = useParams();
  const { getToken, token } = useAuth();
  const [photos, setPhotos] = useState([]);
  const [file, setFile] = useState(null);
  const [caption, setCaption] = useState('');
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState(null);

  const loadPhotos = useCallback(async () => {
    try {
      const authToken = await getToken();
      const res = await apiRequest(`/parties/${partyId}/photos`, { token: authToken });
      setPhotos(res.photos || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    }
  }, [partyId, getToken]);

  useEffect(() => {
    loadPhotos();
  }, [loadPhotos]);

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const authToken = await getToken();
      const formData = new FormData();
      formData.append('photo', file);
      formData.append('caption', caption);
      await apiRequest(`/parties/${partyId}/photos`, {
        method: 'POST',
        token: authToken,
        body: formData,
        isFormData: true,
      });
      setFile(null);
      setCaption('');
      loadPhotos();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(photoId) {
    try {
      const authToken = await getToken();
      await apiRequest(`/parties/${partyId}/photos/${photoId}`, {
        method: 'DELETE',
        token: authToken,
      });
      setPhotos((prev) => prev.filter((p) => p.id !== photoId));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <PartySubNav partyId={partyId} />
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Party Photo Gallery</h1>
        <p className="text-sm text-stone-500">
          Only invited party members can view and share photos here.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <form
        onSubmit={handleUpload}
        className="flex flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-5 sm:flex-row sm:items-center"
      >
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          onChange={(e) => setFile(e.target.files?.[0] || null)}
          className="text-sm text-stone-600 file:mr-3 file:rounded-lg file:border-0 file:bg-amber-100 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-amber-800"
        />
        <input
          value={caption}
          onChange={(e) => setCaption(e.target.value)}
          placeholder="Caption (optional)"
          className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={!file || uploading}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-60"
        >
          <Upload className="h-4 w-4" />
          {uploading ? 'Uploading…' : 'Upload Photo'}
        </button>
      </form>

      {photos.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white p-12 text-center text-sm text-stone-500">
          No photos uploaded yet. Share the first memory!
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {photos.map((photo) => (
            <div key={photo.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs">
              <AuthorizedPhoto
                url={photo.downloadUrl}
                token={token}
                alt={photo.caption || photo.original_filename}
                className="h-56 w-full object-cover"
              />
              <div className="flex items-start justify-between gap-2 p-3.5 text-sm">
                <div>
                  <p className="font-medium text-stone-900">
                    {photo.caption || photo.original_filename}
                  </p>
                  <p className="text-xs text-stone-500">
                    By {photo.uploader_name} · {formatDateTime(photo.created_at)}
                  </p>
                </div>
                <button
                  onClick={() => handleDelete(photo.id)}
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-rose-50 hover:text-rose-600"
                  title="Delete photo"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
