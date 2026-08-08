import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Pencil, Plus, Trash2, X } from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';

const EMPTY_FORM = { title: '', description: '', cta_label: 'Read more', cta_url: '', is_video_style: false };

/**
 * Admin CRUD for the contributor dashboard's hero section. Each post here
 * shows up twice on the contributor dashboard (see HeroSection.jsx): as a
 * slide in the big rotating carousel, and as a compact entry in the
 * independently-scrolling side list — same rows, two renderings, so admin
 * only manages one list.
 */
export default function AdminDashboardPostsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [editing, setEditing] = useState(null); // 'new' | post object | null
  const [form, setForm] = useState(EMPTY_FORM);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const fileInputRef = useRef(null);

  const fetchPosts = async () => {
    setLoading(true);
    try {
      const response = await api.get('/admin/dashboard-posts');
      setItems(response.data.items || []);
    } catch (error) {
      console.error('Failed to load dashboard posts', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchPosts(); }, []);

  useEffect(() => {
    if (!banner) return undefined;
    const timer = setTimeout(() => setBanner(null), 4000);
    return () => clearTimeout(timer);
  }, [banner]);

  const openCreate = () => {
    setEditing('new');
    setForm(EMPTY_FORM);
    setImageFile(null);
    setImagePreview(null);
  };

  const openEdit = (post) => {
    setEditing(post);
    setForm({
      title: post.title,
      description: post.description,
      cta_label: post.cta_label || 'Read more',
      cta_url: post.cta_url || '',
      is_video_style: post.is_video_style,
    });
    setImageFile(null);
    setImagePreview(post.image_url);
  };

  const closeEditor = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setImageFile(null);
    setImagePreview(null);
  };

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const save = async () => {
    if (!form.title.trim() || !form.description.trim()) return;
    if (editing === 'new' && !imageFile) return;
    setSaving(true);
    try {
      const payload = new FormData();
      payload.append('title', form.title.trim());
      payload.append('description', form.description.trim());
      payload.append('cta_label', form.cta_label.trim() || 'Read more');
      payload.append('cta_url', form.cta_url.trim());
      payload.append('is_video_style', form.is_video_style ? '1' : '0');
      if (imageFile) payload.append('image', imageFile);

      const { data } = editing === 'new'
        ? await api.post('/admin/dashboard-posts', payload, { headers: { 'Content-Type': 'multipart/form-data' } })
        : await api.post(`/admin/dashboard-posts/${editing.id}`, payload, { headers: { 'Content-Type': 'multipart/form-data' } });

      setBanner({ type: 'success', text: data.message });
      closeEditor();
      await fetchPosts();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Failed to save post.' });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const { data } = await api.delete(`/admin/dashboard-posts/${deleteTarget.id}`);
      setBanner({ type: 'success', text: data.message });
      setDeleteTarget(null);
      await fetchPosts();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Failed to delete post.' });
    }
  };

  return (
    <AdminLayout
      title="Dashboard Posts"
      subtitle="Powers the hero carousel and side feed on the contributor dashboard — new posts stack below the existing ones."
      actions={(
        <button
          type="button"
          onClick={openCreate}
          className="flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" /> New Post
        </button>
      )}
    >
      {banner && (
        <div className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${
          banner.type === 'success' ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
        }`}>
          {banner.text}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-48 animate-pulse rounded-2xl bg-white ring-1 ring-slate-100" />)}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-16 text-center">
          <ImageIcon className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 text-sm text-slate-400">No posts yet — create one to populate the contributor dashboard's hero section.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((post) => (
            <div key={post.id} className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
              <img src={post.image_url} alt={post.title} className="h-32 w-full object-cover" />
              <div className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">{post.title}</h2>
                  <div className="flex shrink-0 items-center gap-1">
                    <button type="button" onClick={() => openEdit(post)} aria-label={`Edit ${post.title}`} className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700">
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button type="button" onClick={() => setDeleteTarget(post)} aria-label={`Delete ${post.title}`} className="rounded-full p-1.5 text-rose-400 transition hover:bg-rose-50 hover:text-rose-600">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <p className="mt-1 line-clamp-2 text-xs text-slate-500">{post.description}</p>
                {post.is_video_style && (
                  <span className="mt-2 inline-block rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">Video-style card</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / edit modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => !saving && closeEditor()} />
          <div className="relative flex max-h-[85vh] w-full max-w-lg flex-col rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">{editing === 'new' ? 'New Post' : `Edit "${editing.title}"`}</h2>
              <button type="button" onClick={closeEditor} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 flex-1 space-y-4 overflow-y-auto">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Image</label>
                <div className="flex items-center gap-3">
                  <div className="h-20 w-32 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                    {imagePreview ? (
                      <img src={imagePreview} alt="Preview" className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-slate-300"><ImageIcon className="h-6 w-6" /></div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-xl border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    {imagePreview ? 'Replace image' : 'Upload image'}
                  </button>
                  <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={handleImageChange} />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Title</label>
                <input
                  value={form.title}
                  onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                  placeholder="e.g. Learn more about the latest contributor contest"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
                <textarea
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                  rows={2}
                  placeholder="e.g. Read about the winning images and videos in this new blog article."
                  className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Button label</label>
                  <input
                    value={form.cta_label}
                    onChange={(event) => setForm((current) => ({ ...current, cta_label: event.target.value }))}
                    placeholder="Read more"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Link URL (optional)</label>
                  <input
                    value={form.cta_url}
                    onChange={(event) => setForm((current) => ({ ...current, cta_url: event.target.value }))}
                    placeholder="https://…"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.is_video_style}
                  onChange={(event) => setForm((current) => ({ ...current, is_video_style: event.target.checked }))}
                  className="h-4 w-4 rounded border-slate-300"
                />
                Show a play-button overlay (video/social-style card)
              </label>
            </div>

            <div className="mt-5 flex gap-2">
              <button type="button" onClick={closeEditor} disabled={saving} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={save}
                disabled={saving || !form.title.trim() || !form.description.trim() || (editing === 'new' && !imageFile)}
                className="flex-1 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Saving…' : editing === 'new' ? 'Create Post' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => setDeleteTarget(null)} />
          <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <h2 className="text-lg font-bold text-slate-900">Delete "{deleteTarget.title}"?</h2>
            <p className="mt-1.5 text-sm text-slate-500">It will disappear from the contributor dashboard's hero section immediately.</p>
            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setDeleteTarget(null)} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Cancel
              </button>
              <button type="button" onClick={confirmDelete} className="flex-1 rounded-full bg-rose-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-rose-500">
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
