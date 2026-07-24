import { useCallback, useEffect, useState } from 'react';
import { Award, Pencil, Plus, Trash2, X } from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';

const EMPTY_FORM = { name: '', min_paid_downloads: '' };

/**
 * Admin management of contributor gamification tiers (Silver/Gold/
 * Platinum/...) — how many levels exist and how many paid downloads each
 * one requires. A contributor's current level is never stored; every
 * change here applies instantly (see ContributorLevelService).
 */
export default function AdminContributorLevelsPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [editing, setEditing] = useState(null); // level being edited, or 'new'
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchLevels = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get('/admin/contributor-levels');
      setItems(response.data.items || []);
    } catch (error) {
      console.error('Failed to load contributor levels', error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchLevels(); }, [fetchLevels]);

  const openCreate = () => { setEditing('new'); setForm(EMPTY_FORM); };
  const openEdit = (level) => { setEditing(level); setForm({ name: level.name, min_paid_downloads: String(level.min_paid_downloads) }); };

  const submit = async () => {
    if (!form.name.trim() || form.min_paid_downloads === '') return;
    setSubmitting(true);
    const payload = { name: form.name.trim(), min_paid_downloads: Number(form.min_paid_downloads) };
    try {
      const { data } = editing === 'new'
        ? await api.post('/admin/contributor-levels', payload)
        : await api.put(`/admin/contributor-levels/${editing.id}`, payload);
      setBanner({ type: 'success', text: data.message });
      setEditing(null);
      await fetchLevels();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || error.response?.data?.errors?.min_paid_downloads?.[0] || 'Save failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      const { data } = await api.delete(`/admin/contributor-levels/${deleteTarget.id}`);
      setBanner({ type: 'success', text: data.message });
      setDeleteTarget(null);
      await fetchLevels();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Delete failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AdminLayout
      title="Contributor Levels"
      subtitle={`${items.length} level${items.length === 1 ? '' : 's'} · based on paid downloads`}
      actions={(
        <button
          type="button"
          onClick={openCreate}
          className="flex items-center gap-1.5 rounded-full bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" /> New Level
        </button>
      )}
    >
      <div className="mx-auto max-w-3xl">
        {banner && (
          <div className={`mt-4 rounded-xl px-4 py-3 text-sm font-medium ${banner.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
            {banner.text}
            <button type="button" className="float-right font-bold" onClick={() => setBanner(null)}>×</button>
          </div>
        )}

        <p className="mt-4 text-sm text-slate-500">
          A contributor's level is resolved live from how many times their content has been paid-downloaded —
          nothing is stored per contributor, so editing a threshold below applies to everyone instantly.
        </p>

        {loading ? (
          <div className="mt-6 space-y-3">
            {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-20 animate-pulse rounded-2xl bg-white ring-1 ring-slate-100" />)}
          </div>
        ) : (
          <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {items.map((level) => (
              <div key={level.id} className="flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 last:border-b-0">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-900 text-sm font-bold text-white">
                    {level.level_number}
                  </span>
                  <div>
                    <p className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                      <Award className="h-4 w-4 text-slate-400" /> {level.name}
                    </p>
                    <p className="text-xs text-slate-500">{level.min_paid_downloads} paid downloads and up</p>
                  </div>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(level)}
                    className="flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(level)}
                    className="flex items-center justify-center rounded-full border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-600 transition hover:bg-rose-50"
                    aria-label={`Delete ${level.name}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add / edit modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => !submitting && setEditing(null)} />
          <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">{editing === 'new' ? 'New Level' : `Edit ${editing.name}`}</h2>
              <button type="button" onClick={() => setEditing(null)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Name</label>
                <input
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="e.g. Gold"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Minimum paid downloads</label>
                <input
                  type="number"
                  min="0"
                  value={form.min_paid_downloads}
                  onChange={(event) => setForm((current) => ({ ...current, min_paid_downloads: event.target.value }))}
                  placeholder="e.g. 50"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
                <p className="mt-1.5 text-[11px] text-slate-400">
                  A contributor reaches this level once their content has been paid-downloaded at least this many times. Must be unique across all levels.
                </p>
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                disabled={submitting}
                className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submit}
                disabled={submitting || !form.name.trim() || form.min_paid_downloads === ''}
                className="flex-1 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Saving…' : editing === 'new' ? 'Create Level' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => !submitting && setDeleteTarget(null)} />
          <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <h2 className="text-lg font-bold text-slate-900">Delete "{deleteTarget.name}"?</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Contributors currently at this level will drop to whichever tier they still qualify for. This can't be undone.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={submitting}
                className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={submitting}
                className="flex-1 rounded-full bg-rose-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-rose-500 disabled:opacity-50"
              >
                {submitting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
