import { useEffect, useState } from 'react';
import { FolderPlus, Pencil, Plus, Trash2, X } from 'lucide-react';
import api from '../services/api';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import Toast from '../components/Toast';
import './ContributorDashboard.css';

const EMPTY_FORM = { name: '', description: '', upload_ids: [] };

/** Shutterstock's "Collections": contributor-curated named groups of their own assets. */
export default function ContributorCollections() {
  const [collections, setCollections] = useState([]);
  const [allUploads, setAllUploads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [activeCollection, setActiveCollection] = useState(null);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [addingIds, setAddingIds] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchCollections = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/contributor/collections');
      setCollections(data.items || []);
    } catch (error) {
      console.error('Failed to load collections', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchAllUploads = async () => {
    if (allUploads.length > 0) return;
    const { data } = await api.get('/contributor/images');
    setAllUploads(Array.isArray(data) ? data : data.uploads || data.images || []);
  };

  useEffect(() => { fetchCollections(); }, []);

  const openCreate = async () => {
    setForm(EMPTY_FORM);
    await fetchAllUploads();
    setCreateOpen(true);
  };

  const toggleUploadInForm = (id) => {
    setForm((current) => ({
      ...current,
      upload_ids: current.upload_ids.includes(id)
        ? current.upload_ids.filter((existing) => existing !== id)
        : [...current.upload_ids, id],
    }));
  };

  const submitCollection = async () => {
    if (!form.name.trim()) return;
    setSubmitting(true);
    try {
      const { data } = await api.post('/contributor/collections', {
        name: form.name.trim(),
        description: form.description.trim() || null,
        upload_ids: form.upload_ids,
      });
      setToast({ visible: true, type: 'success', message: data.message });
      setCreateOpen(false);
      await fetchCollections();
    } catch (error) {
      setToast({ visible: true, type: 'error', message: error.response?.data?.message || 'Failed to create collection.' });
    } finally {
      setSubmitting(false);
    }
  };

  const openDetail = async (collectionSummary) => {
    try {
      const { data } = await api.get(`/contributor/collections/${collectionSummary.id}`);
      setActiveCollection(data.collection);
      setAddingIds([]);
      setEditingName(false);
      await fetchAllUploads();
    } catch {
      setToast({ visible: true, type: 'error', message: 'Failed to load collection.' });
    }
  };

  const refreshActive = async () => {
    if (!activeCollection) return;
    const { data } = await api.get(`/contributor/collections/${activeCollection.id}`);
    setActiveCollection(data.collection);
  };

  const saveName = async () => {
    if (!nameDraft.trim()) return;
    try {
      await api.patch(`/contributor/collections/${activeCollection.id}`, { name: nameDraft.trim() });
      setEditingName(false);
      await refreshActive();
      await fetchCollections();
    } catch {
      setToast({ visible: true, type: 'error', message: 'Failed to rename collection.' });
    }
  };

  const removeFromCollection = async (uploadId) => {
    try {
      await api.delete(`/contributor/collections/${activeCollection.id}/uploads/${uploadId}`);
      await refreshActive();
      await fetchCollections();
    } catch {
      setToast({ visible: true, type: 'error', message: 'Failed to remove asset.' });
    }
  };

  const addToCollection = async () => {
    if (addingIds.length === 0) return;
    try {
      const { data } = await api.post(`/contributor/collections/${activeCollection.id}/uploads`, { upload_ids: addingIds });
      setToast({ visible: true, type: 'success', message: data.message });
      setAddingIds([]);
      await refreshActive();
      await fetchCollections();
    } catch {
      setToast({ visible: true, type: 'error', message: 'Failed to add assets.' });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const { data } = await api.delete(`/contributor/collections/${deleteTarget.id}`);
      setToast({ visible: true, type: 'success', message: data.message });
      setDeleteTarget(null);
      setActiveCollection(null);
      await fetchCollections();
    } catch {
      setToast({ visible: true, type: 'error', message: 'Failed to delete collection.' });
    }
  };

  return (
    <div className="contributor-dashboard">
      <div className="page-shell">
        <ContributorSidebar onPanelSelect={() => {}} onPortfolioClick={() => {}} />

        <div className="main-content">
          <ContributorHeader onUploadClick={() => {}} onProfileClick={() => {}} />

          <main className="content-area">
            <div className="portfolio-header-row">
              <div>
                <h1>Collections</h1>
                <p className="mt-1 text-sm text-slate-500">Group your own assets into curated sets — great for sharing a themed set of work.</p>
              </div>
              <button
                type="button"
                onClick={openCreate}
                className="flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
              >
                <Plus className="h-4 w-4" /> New Collection
              </button>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-48 animate-pulse rounded-2xl bg-slate-100" />)}
              </div>
            ) : collections.length === 0 ? (
              <div className="empty-portfolio-state">
                <FolderPlus className="mx-auto mb-2 h-8 w-8 text-slate-300" />
                <h2>No collections yet.</h2>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                {collections.map((collection) => (
                  <button
                    key={collection.id}
                    type="button"
                    onClick={() => openDetail(collection)}
                    className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div className="aspect-[4/3] overflow-hidden bg-slate-100">
                      {collection.cover_url ? (
                        <img src={collection.cover_url} alt={collection.name} className="h-full w-full object-cover transition group-hover:scale-105" loading="lazy" />
                      ) : (
                        <div className="flex h-full items-center justify-center text-slate-300">
                          <FolderPlus className="h-8 w-8" />
                        </div>
                      )}
                    </div>
                    <div className="p-4">
                      <h3 className="truncate text-sm font-bold text-slate-900">{collection.name}</h3>
                      <p className="mt-0.5 text-xs text-slate-400">{collection.uploads_count} asset{collection.uploads_count === 1 ? '' : 's'}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </main>

          <ContributorFooter />
        </div>
      </div>

      {/* Create collection modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => !submitting && setCreateOpen(false)} />
          <div className="relative w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">New Collection</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Name</label>
                <input
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="e.g. Golden Hour Portraits"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Description (optional)</label>
                <textarea
                  value={form.description}
                  onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
                  rows={2}
                  className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {allUploads.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Add assets (optional)</label>
                  <div className="grid max-h-48 grid-cols-4 gap-2 overflow-y-auto rounded-xl bg-slate-50 p-2 sm:grid-cols-6">
                    {allUploads.map((upload) => {
                      const checked = form.upload_ids.includes(upload.id);
                      return (
                        <button
                          key={upload.id}
                          type="button"
                          onClick={() => toggleUploadInForm(upload.id)}
                          className={`aspect-square overflow-hidden rounded-lg ring-2 transition ${checked ? 'ring-blue-500' : 'ring-transparent opacity-70 hover:opacity-100'}`}
                        >
                          {(upload.thumbnail_url || upload.image_url) && <img src={upload.thumbnail_url || upload.image_url} alt={upload.filename} className="h-full w-full object-cover" loading="lazy" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} disabled={submitting} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={submitCollection}
                disabled={submitting || !form.name.trim()}
                className="flex-1 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Creating…' : 'Create Collection'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collection detail modal */}
      {activeCollection && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => setActiveCollection(null)} />
          <div className="relative flex max-h-[85vh] w-full max-w-2xl flex-col rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <div className="flex items-start justify-between">
              <div className="min-w-0 flex-1">
                {editingName ? (
                  <div className="flex items-center gap-2">
                    <input
                      value={nameDraft}
                      onChange={(event) => setNameDraft(event.target.value)}
                      autoFocus
                      className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-lg font-bold outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                    />
                    <button type="button" onClick={saveName} className="rounded-full bg-slate-900 px-3 py-1.5 text-xs font-bold text-white">Save</button>
                  </div>
                ) : (
                  <div className="flex items-center gap-2">
                    <h2 className="truncate text-lg font-bold text-slate-900">{activeCollection.name}</h2>
                    <button
                      type="button"
                      onClick={() => { setEditingName(true); setNameDraft(activeCollection.name); }}
                      className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
                      aria-label="Rename collection"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
                {activeCollection.description && <p className="mt-1 text-xs text-slate-500">{activeCollection.description}</p>}
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setDeleteTarget(activeCollection)} className="rounded-full p-2 text-rose-500 hover:bg-rose-50" aria-label="Delete collection">
                  <Trash2 className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setActiveCollection(null)} className="rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="Close">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 flex-1 overflow-y-auto">
              <p className="mb-2 text-xs font-semibold text-slate-700">Assets ({activeCollection.uploads?.length || 0})</p>
              {activeCollection.uploads?.length > 0 ? (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {activeCollection.uploads.map((upload) => (
                    <div key={upload.id} className="group relative aspect-square overflow-hidden rounded-lg bg-slate-100">
                      {upload.thumbnail_url && <img src={upload.thumbnail_url} alt={upload.filename} className="h-full w-full object-cover" loading="lazy" />}
                      <button
                        type="button"
                        onClick={() => removeFromCollection(upload.id)}
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/70 text-white opacity-0 transition group-hover:opacity-100"
                        aria-label={`Remove ${upload.filename}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No assets in this collection yet.</p>
              )}

              <p className="mb-2 mt-5 text-xs font-semibold text-slate-700">Add more assets</p>
              <div className="grid max-h-48 grid-cols-4 gap-2 overflow-y-auto rounded-xl bg-slate-50 p-2 sm:grid-cols-6">
                {allUploads.filter((upload) => !activeCollection.uploads?.some((linked) => linked.id === upload.id)).map((upload) => {
                  const checked = addingIds.includes(upload.id);
                  return (
                    <button
                      key={upload.id}
                      type="button"
                      onClick={() => setAddingIds((current) => (checked ? current.filter((id) => id !== upload.id) : [...current, upload.id]))}
                      className={`aspect-square overflow-hidden rounded-lg ring-2 transition ${checked ? 'ring-blue-500' : 'ring-transparent opacity-70 hover:opacity-100'}`}
                    >
                      {(upload.thumbnail_url || upload.image_url) && <img src={upload.thumbnail_url || upload.image_url} alt={upload.filename} className="h-full w-full object-cover" loading="lazy" />}
                    </button>
                  );
                })}
              </div>
              {addingIds.length > 0 && (
                <button
                  type="button"
                  onClick={addToCollection}
                  className="mt-2 w-full rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-700"
                >
                  Add {addingIds.length} asset{addingIds.length === 1 ? '' : 's'} to collection
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => setDeleteTarget(null)} />
          <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <h2 className="text-lg font-bold text-slate-900">Delete "{deleteTarget.name}"?</h2>
            <p className="mt-1.5 text-sm text-slate-500">This can't be undone. Your assets themselves won't be deleted, just this grouping.</p>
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

      <Toast
        type={toast.type}
        message={toast.message}
        visible={toast.visible}
        onClose={() => setToast((current) => ({ ...current, visible: false }))}
      />
    </div>
  );
}
