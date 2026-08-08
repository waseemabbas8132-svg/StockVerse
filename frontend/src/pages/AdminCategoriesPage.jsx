import { useEffect, useMemo, useState } from 'react';
import { FolderTree, Pencil, Plus, Trash2, X } from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';

const EMPTY_FORM = { name: '', subs: [], subInput: '' };

// Each content type is an independently admin-managed taxonomy — a "Business"
// category under Video is a different row from "Business" under Image.
const CONTENT_TYPE_TABS = [
  { value: 'image', label: 'Images' },
  { value: 'video', label: 'Videos' },
  { value: 'illustration', label: 'Illustrations' },
  { value: 'vector', label: 'Vectors' },
];

/**
 * Admin CRUD for the content category taxonomy — separate per content type
 * (Images/Videos/Illustrations/Vectors), switched via tabs. Subcategories
 * are edited as removable chips with an add-input that also accepts a
 * comma-separated paste ("Dogs, Cats, Birds") to add many at once. The
 * contributor submit forms read this same taxonomy live via
 * /public/categories, picking the group matching the asset's content type.
 */
export default function AdminCategoriesPage() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [activeType, setActiveType] = useState('image');
  const [editing, setEditing] = useState(null); // 'new' | category object | null
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchCategories = async () => {
    setLoading(true);
    try {
      const response = await api.get('/admin/categories');
      setItems(response.data.items || []);
    } catch (error) {
      console.error('Failed to load categories', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchCategories(); }, []);

  useEffect(() => {
    if (!banner) return undefined;
    const timer = setTimeout(() => setBanner(null), 4000);
    return () => clearTimeout(timer);
  }, [banner]);

  const visibleItems = useMemo(
    () => items.filter((item) => (item.content_type || 'image') === activeType),
    [items, activeType]
  );

  const countForType = (type) => items.filter((item) => (item.content_type || 'image') === type).length;

  const openCreate = () => { setEditing('new'); setForm(EMPTY_FORM); };
  const openEdit = (category) => {
    setEditing(category);
    setForm({ name: category.name, subs: category.sub_categories || [], subInput: '' });
  };
  const closeEditor = () => { setEditing(null); setForm(EMPTY_FORM); };

  // Accepts a single name or a comma-separated batch in one go.
  const addSubsFromInput = () => {
    const parts = form.subInput.split(',').map((part) => part.trim()).filter(Boolean);
    if (parts.length === 0) return;
    setForm((current) => ({
      ...current,
      subs: [...current.subs, ...parts.filter((part) => !current.subs.includes(part))],
      subInput: '',
    }));
  };

  const removeSub = (sub) => {
    setForm((current) => ({ ...current, subs: current.subs.filter((existing) => existing !== sub) }));
  };

  const save = async () => {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const payload = { name: form.name.trim(), sub_categories: form.subs, content_type: activeType };
      const { data } = editing === 'new'
        ? await api.post('/admin/categories', payload)
        : await api.put(`/admin/categories/${editing.id}`, payload);
      setBanner({ type: 'success', text: data.message });
      closeEditor();
      await fetchCategories();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Failed to save category.' });
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const { data } = await api.delete(`/admin/categories/${deleteTarget.id}`);
      setBanner({ type: 'success', text: data.message });
      setDeleteTarget(null);
      await fetchCategories();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Failed to delete category.' });
    }
  };

  return (
    <AdminLayout
      title="Categories"
      subtitle="The content taxonomy contributors pick from when submitting — changes apply to new submissions immediately."
      actions={(
        <button
          type="button"
          onClick={openCreate}
          className="flex items-center gap-2 rounded-full bg-blue-600 px-4 py-2 text-sm font-bold text-white transition hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" /> New Category
        </button>
      )}
    >
      <div className="mb-5 flex flex-wrap gap-2">
        {CONTENT_TYPE_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => setActiveType(tab.value)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              activeType === tab.value
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50'
            }`}
          >
            {tab.label} ({loading ? '…' : countForType(tab.value)})
          </button>
        ))}
      </div>

      {banner && (
        <div className={`mb-4 rounded-xl px-4 py-3 text-sm font-medium ${
          banner.type === 'success' ? 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200' : 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
        }`}>
          {banner.text}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 6 }, (_, index) => <div key={index} className="h-32 animate-pulse rounded-2xl bg-white ring-1 ring-slate-100" />)}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="mt-16 text-center">
          <FolderTree className="mx-auto h-8 w-8 text-slate-300" />
          <p className="mt-3 text-sm text-slate-400">
            No {CONTENT_TYPE_TABS.find((tab) => tab.value === activeType)?.label.toLowerCase()} categories yet. Create one so contributors can tag their content.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleItems.map((category) => (
            <div key={category.id} className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
              <div className="flex items-start justify-between gap-3">
                <h2 className="text-sm font-bold text-slate-900">{category.name}</h2>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(category)}
                    aria-label={`Edit ${category.name}`}
                    className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(category)}
                    aria-label={`Delete ${category.name}`}
                    className="rounded-full p-2 text-rose-400 transition hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <p className="mt-1 text-xs font-semibold text-slate-400">
                {(category.sub_categories || []).length} subcategories
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(category.sub_categories || []).slice(0, 10).map((sub) => (
                  <span key={sub} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-600">{sub}</span>
                ))}
                {(category.sub_categories || []).length > 10 && (
                  <span className="rounded-full bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-400">
                    +{category.sub_categories.length - 10} more
                  </span>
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
              <h2 className="text-lg font-bold text-slate-900">
                {editing === 'new'
                  ? `New ${CONTENT_TYPE_TABS.find((tab) => tab.value === activeType)?.label.slice(0, -1)} Category`
                  : `Edit "${editing.name}"`}
              </h2>
              <button type="button" onClick={closeEditor} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>
            {editing === 'new' && (
              <p className="mt-1 text-xs text-slate-400">
                Creating under <strong>{CONTENT_TYPE_TABS.find((tab) => tab.value === activeType)?.label}</strong> — switch tabs before creating to add it under a different content type.
              </p>
            )}

            <div className="mt-4 flex-1 space-y-4 overflow-y-auto">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Category name</label>
                <input
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  placeholder="e.g. Nature and landscapes"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Subcategories ({form.subs.length})
                </label>
                <div className="flex gap-2">
                  <input
                    value={form.subInput}
                    onChange={(event) => setForm((current) => ({ ...current, subInput: event.target.value }))}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        addSubsFromInput();
                      }
                    }}
                    placeholder="Add one, or paste comma-separated: Dogs, Cats, Birds"
                    className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                  />
                  <button
                    type="button"
                    onClick={addSubsFromInput}
                    disabled={!form.subInput.trim()}
                    className="shrink-0 rounded-xl bg-slate-900 px-4 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Add
                  </button>
                </div>
                {form.subs.length === 0 ? (
                  <p className="mt-3 text-xs text-slate-400">No subcategories yet — optional. Adding at least one is what makes "Category 2" appear in the submit form for this content type.</p>
                ) : (
                  <div className="mt-3 flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                    {form.subs.map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => removeSub(sub)}
                        title="Remove"
                        className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-rose-50 hover:text-rose-700"
                      >
                        {sub} <span aria-hidden="true">×</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex gap-2">
              <button type="button" onClick={closeEditor} disabled={saving} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={save}
                disabled={saving || !form.name.trim()}
                className="flex-1 rounded-full bg-blue-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? 'Saving…' : editing === 'new' ? 'Create Category' : 'Save Changes'}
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
            <h2 className="text-lg font-bold text-slate-900">Delete "{deleteTarget.name}"?</h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Contributors will no longer be able to pick it. Existing content tagged with it keeps its label.
            </p>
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
