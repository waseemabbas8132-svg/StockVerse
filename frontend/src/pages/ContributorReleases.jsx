import { useEffect, useState } from 'react';
import { FileText, Plus, ShieldAlert, Trash2, Upload as UploadIcon, X } from 'lucide-react';
import api from '../services/api';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import Toast from '../components/Toast';
import './ContributorDashboard.css';

const EMPTY_FORM = {
  type: 'model',
  subject_name: '',
  notes: '',
  document: null,
  upload_ids: [],
  model_ethnicity: '',
  model_age_range: '',
  model_gender: '',
};

const MODEL_ETHNICITIES = [
  'Asian', 'Black / African descent', 'Hispanic / Latino', 'Middle Eastern',
  'Native American / Indigenous', 'Pacific Islander', 'White / Caucasian', 'Mixed / Other', 'Prefer not to say',
];
const MODEL_AGE_RANGES = ['Under 18', '18–24', '25–34', '35–44', '45–54', '55–64', '65+'];
const MODEL_GENDERS = ['Female', 'Male', 'Non-binary', 'Prefer not to say'];

/** Which downloadable paper template applies to the current form selection. */
const paperFormFor = (form) => {
  if (form.type === 'property') return '/legal-forms/property-release-template.html';
  return form.model_age_range === 'Under 18'
    ? '/legal-forms/minor-release-template.html'
    : '/legal-forms/model-release-template.html';
};

/** Shutterstock's "Manage releases": model/property release documents, each linkable to many assets from the same shoot. */
export default function ContributorReleases() {
  const [releases, setReleases] = useState([]);
  const [needsRelease, setNeedsRelease] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const [activeRelease, setActiveRelease] = useState(null);
  const [allUploads, setAllUploads] = useState([]);
  const [addingIds, setAddingIds] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const fetchReleases = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/contributor/releases');
      setReleases(data.items || []);
      setNeedsRelease(data.needs_release || []);
    } catch (error) {
      console.error('Failed to load releases', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchReleases(); }, []);

  const openCreate = (preselectId) => {
    setForm({ ...EMPTY_FORM, upload_ids: preselectId ? [preselectId] : [] });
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

  const submitRelease = async () => {
    if (!form.subject_name.trim()) return;
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('type', form.type);
      formData.append('subject_name', form.subject_name.trim());
      if (form.notes.trim()) formData.append('notes', form.notes.trim());
      if (form.document) formData.append('document', form.document);
      if (form.type === 'model') {
        if (form.model_ethnicity) formData.append('model_ethnicity', form.model_ethnicity);
        if (form.model_age_range) formData.append('model_age_range', form.model_age_range);
        if (form.model_gender) formData.append('model_gender', form.model_gender);
      }
      form.upload_ids.forEach((id) => formData.append('upload_ids[]', id));

      const { data } = await api.post('/contributor/releases', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setToast({ visible: true, type: 'success', message: data.message });
      setCreateOpen(false);
      await fetchReleases();
    } catch (error) {
      setToast({ visible: true, type: 'error', message: error.response?.data?.message || 'Failed to create release.' });
    } finally {
      setSubmitting(false);
    }
  };

  const openReleaseDetail = async (releaseSummary) => {
    try {
      const { data } = await api.get(`/contributor/releases/${releaseSummary.id}`);
      setActiveRelease(data.release);
      setAddingIds([]);
      if (allUploads.length === 0) {
        const uploadsResponse = await api.get('/contributor/images');
        const payload = uploadsResponse.data;
        setAllUploads(Array.isArray(payload) ? payload : payload.uploads || payload.images || []);
      }
    } catch (error) {
      setToast({ visible: true, type: 'error', message: 'Failed to load release.' });
    }
  };

  const refreshActiveRelease = async () => {
    if (!activeRelease) return;
    const { data } = await api.get(`/contributor/releases/${activeRelease.id}`);
    setActiveRelease(data.release);
  };

  const removeFromRelease = async (uploadId) => {
    try {
      await api.delete(`/contributor/releases/${activeRelease.id}/uploads/${uploadId}`);
      await refreshActiveRelease();
      await fetchReleases();
    } catch {
      setToast({ visible: true, type: 'error', message: 'Failed to remove asset.' });
    }
  };

  const addToRelease = async () => {
    if (addingIds.length === 0) return;
    try {
      const { data } = await api.post(`/contributor/releases/${activeRelease.id}/attach`, { upload_ids: addingIds });
      setToast({ visible: true, type: 'success', message: data.message });
      setAddingIds([]);
      await refreshActiveRelease();
      await fetchReleases();
    } catch {
      setToast({ visible: true, type: 'error', message: 'Failed to add assets.' });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      const { data } = await api.delete(`/contributor/releases/${deleteTarget.id}`);
      setToast({ visible: true, type: 'success', message: data.message });
      setDeleteTarget(null);
      setActiveRelease(null);
      await fetchReleases();
    } catch {
      setToast({ visible: true, type: 'error', message: 'Failed to delete release.' });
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
                <h1>Manage Releases</h1>
                <p className="mt-1 text-sm text-slate-500">Model and property release documents, linked to the assets they cover.</p>
              </div>
              <button
                type="button"
                onClick={() => openCreate()}
                className="flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
              >
                <Plus className="h-4 w-4" /> New Release
              </button>
            </div>

            {loading ? (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-40 animate-pulse rounded-2xl bg-slate-100" />)}
              </div>
            ) : (
              <>
                {needsRelease.length > 0 && (
                  <div className="mb-8 rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
                    <div className="mb-3 flex items-center gap-2">
                      <ShieldAlert className="h-4 w-4 text-amber-600" />
                      <h2 className="text-sm font-bold text-amber-900">Needs a release ({needsRelease.length})</h2>
                    </div>
                    <p className="mb-3 text-xs text-amber-800">These assets were flagged as containing a recognizable person or private property, but aren't linked to a release yet.</p>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
                      {needsRelease.map((upload) => (
                        <button
                          key={upload.id}
                          type="button"
                          onClick={() => openCreate(upload.id)}
                          className="group overflow-hidden rounded-xl bg-white ring-1 ring-amber-200 transition hover:ring-2 hover:ring-amber-400"
                        >
                          <div className="aspect-square overflow-hidden bg-slate-100">
                            {upload.thumbnail_url && <img src={upload.thumbnail_url} alt={upload.filename} className="h-full w-full object-cover" loading="lazy" />}
                          </div>
                          <p className="truncate px-2 py-1.5 text-[11px] font-medium text-slate-600 group-hover:text-amber-700">{upload.filename}</p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {releases.length === 0 ? (
                  <div className="empty-portfolio-state">
                    <h2>No releases yet.</h2>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {releases.map((release) => (
                      <button
                        key={release.id}
                        type="button"
                        onClick={() => openReleaseDetail(release)}
                        className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <div className="flex items-center justify-between">
                          <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ring-1 ring-inset ${
                            release.type === 'model' ? 'bg-violet-50 text-violet-700 ring-violet-200' : 'bg-blue-50 text-blue-700 ring-blue-200'
                          }`}>
                            {release.type} release
                          </span>
                          {release.document_url && <FileText className="h-4 w-4 text-slate-400" />}
                        </div>
                        <h3 className="mt-3 text-base font-bold text-slate-900">{release.subject_name}</h3>
                        {release.notes && <p className="mt-1 line-clamp-2 text-xs text-slate-500">{release.notes}</p>}
                        <p className="mt-3 text-xs font-semibold text-slate-400">{release.uploads_count} asset{release.uploads_count === 1 ? '' : 's'} linked</p>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </main>

          <ContributorFooter />
        </div>
      </div>

      {/* Create release modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => !submitting && setCreateOpen(false)} />
          <div className="relative w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">New Release</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Release type</label>
                <div className="grid grid-cols-2 gap-2">
                  {['model', 'property'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setForm((current) => ({ ...current, type }))}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-semibold capitalize transition ${
                        form.type === type ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {type} release
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Subject name</label>
                <input
                  value={form.subject_name}
                  onChange={(event) => setForm((current) => ({ ...current, subject_name: event.target.value }))}
                  placeholder={form.type === 'model' ? "e.g. Jane Doe" : 'e.g. 123 Main St residence'}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              {form.type === 'model' && (
                <div className="space-y-3 rounded-xl bg-slate-50 p-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Model ethnicity</label>
                    <select
                      value={form.model_ethnicity}
                      onChange={(event) => setForm((current) => ({ ...current, model_ethnicity: event.target.value }))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                    >
                      <option value="">Select</option>
                      {MODEL_ETHNICITIES.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Model age</label>
                    <select
                      value={form.model_age_range}
                      onChange={(event) => setForm((current) => ({ ...current, model_age_range: event.target.value }))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                    >
                      <option value="">Select</option>
                      {MODEL_AGE_RANGES.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                    {form.model_age_range === 'Under 18' && (
                      <p className="mt-1.5 text-xs font-medium text-amber-700">
                        Models under 18 need a Minor Release signed by a parent or legal guardian, not a standard Model Release.
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Model gender</label>
                    <select
                      value={form.model_gender}
                      onChange={(event) => setForm((current) => ({ ...current, model_gender: event.target.value }))}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                    >
                      <option value="">Select</option>
                      {MODEL_GENDERS.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Notes (optional)</label>
                <textarea
                  value={form.notes}
                  onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
                  rows={2}
                  className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Signed document (optional)</label>
                <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3.5 py-3 text-xs text-slate-500 hover:bg-slate-50">
                  <UploadIcon className="h-4 w-4" />
                  {form.document ? form.document.name : 'PDF, JPG, or PNG — up to 10MB'}
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    hidden
                    onChange={(event) => setForm((current) => ({ ...current, document: event.target.files?.[0] || null }))}
                  />
                </label>
              </div>

              {needsRelease.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Link assets</label>
                  <div className="grid max-h-40 grid-cols-4 gap-2 overflow-y-auto rounded-xl bg-slate-50 p-2 sm:grid-cols-6">
                    {needsRelease.map((upload) => {
                      const checked = form.upload_ids.includes(upload.id);
                      return (
                        <button
                          key={upload.id}
                          type="button"
                          onClick={() => toggleUploadInForm(upload.id)}
                          className={`aspect-square overflow-hidden rounded-lg ring-2 transition ${checked ? 'ring-blue-500' : 'ring-transparent opacity-70 hover:opacity-100'}`}
                        >
                          {upload.thumbnail_url && <img src={upload.thumbnail_url} alt={upload.filename} className="h-full w-full object-cover" loading="lazy" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <a
                href={paperFormFor(form)}
                target="_blank"
                rel="noreferrer"
                className="block text-center text-xs font-semibold text-blue-600 hover:underline"
              >
                Download paper form
              </a>
            </div>

            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} disabled={submitting} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={submitRelease}
                disabled={submitting || !form.subject_name.trim()}
                className="flex-1 rounded-full bg-slate-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Creating…' : 'Create Release'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Release detail modal */}
      {activeRelease && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => setActiveRelease(null)} />
          <div className="relative flex max-h-[85vh] w-full max-w-2xl flex-col rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <div className="flex items-start justify-between">
              <div>
                <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold uppercase ring-1 ring-inset ${
                  activeRelease.type === 'model' ? 'bg-violet-50 text-violet-700 ring-violet-200' : 'bg-blue-50 text-blue-700 ring-blue-200'
                }`}>
                  {activeRelease.type} release
                </span>
                <h2 className="mt-2 text-lg font-bold text-slate-900">{activeRelease.subject_name}</h2>
                {(activeRelease.model_ethnicity || activeRelease.model_age_range || activeRelease.model_gender) && (
                  <p className="mt-1 text-xs text-slate-500">
                    {[activeRelease.model_age_range, activeRelease.model_gender, activeRelease.model_ethnicity].filter(Boolean).join(' · ')}
                  </p>
                )}
                {activeRelease.notes && <p className="mt-1 text-xs text-slate-500">{activeRelease.notes}</p>}
                {activeRelease.document_url && (
                  <a href={activeRelease.document_url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
                    <FileText className="h-3.5 w-3.5" /> View document
                  </a>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setDeleteTarget(activeRelease)} className="rounded-full p-2 text-rose-500 hover:bg-rose-50" aria-label="Delete release">
                  <Trash2 className="h-4 w-4" />
                </button>
                <button type="button" onClick={() => setActiveRelease(null)} className="rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="Close">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="mt-4 flex-1 overflow-y-auto">
              <p className="mb-2 text-xs font-semibold text-slate-700">Linked assets ({activeRelease.uploads?.length || 0})</p>
              {activeRelease.uploads?.length > 0 ? (
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {activeRelease.uploads.map((upload) => (
                    <div key={upload.id} className="group relative aspect-square overflow-hidden rounded-lg bg-slate-100">
                      {upload.thumbnail_url && <img src={upload.thumbnail_url} alt={upload.filename} className="h-full w-full object-cover" loading="lazy" />}
                      <button
                        type="button"
                        onClick={() => removeFromRelease(upload.id)}
                        className="absolute right-1 top-1 flex h-6 w-6 items-center justify-center rounded-full bg-slate-900/70 text-white opacity-0 transition group-hover:opacity-100"
                        aria-label={`Remove ${upload.filename}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">No assets linked yet.</p>
              )}

              <p className="mb-2 mt-5 text-xs font-semibold text-slate-700">Add more assets</p>
              <div className="grid max-h-48 grid-cols-4 gap-2 overflow-y-auto rounded-xl bg-slate-50 p-2 sm:grid-cols-6">
                {allUploads.filter((upload) => !activeRelease.uploads?.some((linked) => linked.id === upload.id)).map((upload) => {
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
                  onClick={addToRelease}
                  className="mt-2 w-full rounded-full bg-slate-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-slate-700"
                >
                  Add {addingIds.length} asset{addingIds.length === 1 ? '' : 's'} to release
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
            <h2 className="text-lg font-bold text-slate-900">Delete "{deleteTarget.subject_name}"?</h2>
            <p className="mt-1.5 text-sm text-slate-500">This can't be undone. Linked assets will no longer be covered by this release.</p>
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
