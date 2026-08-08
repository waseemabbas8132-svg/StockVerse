import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, FileText, Search, Upload as UploadIcon, X } from 'lucide-react';
import api from '../services/api';

const MODEL_ETHNICITIES = [
  'Asian', 'Black / African descent', 'Hispanic / Latino', 'Middle Eastern',
  'Native American / Indigenous', 'Pacific Islander', 'White / Caucasian', 'Mixed / Other', 'Prefer not to say',
];
const MODEL_AGE_RANGES = ['Under 18', '18–24', '25–34', '35–44', '45–54', '55–64', '65+'];
const MODEL_GENDERS = ['Female', 'Male', 'Non-binary', 'Prefer not to say'];

const EMPTY_FORM = {
  document: null,
  subject_name: '',
  type: 'model',
  model_ethnicity: '',
  model_age_range: '',
  model_gender: '',
};

/** Which downloadable paper template matches the current form selection. */
const paperFormFor = (form) => {
  if (form.type === 'property') return '/legal-forms/property-release-template.html';
  return form.model_age_range === 'Under 18'
    ? '/legal-forms/minor-release-template.html'
    : '/legal-forms/model-release-template.html';
};

const underlineSelect = 'w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[15px] text-slate-900 outline-none transition focus:border-slate-900 appearance-none pr-6';

function UnderlineSelect({ value, onChange, children, ariaLabel }) {
  return (
    <div className="relative">
      <select value={value} onChange={onChange} className={underlineSelect} aria-label={ariaLabel}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-0 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
    </div>
  );
}

/**
 * Shutterstock-style "Releases" panel for the submit form — replaces the old
 * Rights & Releases toggle chips. Lets the contributor attach existing
 * model/property release documents to the open upload, or create a new one
 * (signed document + subject details) inline without leaving the form.
 *
 * Whether a release is genuinely REQUIRED is enforced by the review
 * pipeline's model-release gate (a person detected with no model release
 * attached blocks publish) — this panel is the flow that satisfies it.
 */
export default function ReleasesPanel({ uploadId, attachedReleases = [], onChanged }) {
  const [open, setOpen] = useState(true);
  const [attached, setAttached] = useState(attachedReleases);
  const [allReleases, setAllReleases] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [typeFilter, setTypeFilter] = useState('all');
  const [sortOrder, setSortOrder] = useState('newest');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  // Re-seed attached list whenever the drawer switches to another image.
  useEffect(() => {
    setAttached(attachedReleases);
    setCreateOpen(false);
    setForm(EMPTY_FORM);
    setError('');
    // attachedReleases is a fresh array per showImage fetch — uploadId is
    // the meaningful identity here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uploadId]);

  useEffect(() => {
    let cancelled = false;
    setLoadingList(true);
    api.get('/contributor/releases')
      .then((response) => { if (!cancelled) setAllReleases(response.data.items || []); })
      .catch(() => { if (!cancelled) setAllReleases([]); })
      .finally(() => { if (!cancelled) setLoadingList(false); });
    return () => { cancelled = true; };
  }, [uploadId]);

  const attachedIds = useMemo(() => new Set(attached.map((release) => release.id)), [attached]);

  const availableReleases = useMemo(() => {
    const query = search.trim().toLowerCase();
    return allReleases
      .filter((release) => !attachedIds.has(release.id))
      .filter((release) => typeFilter === 'all' || release.type === typeFilter)
      .filter((release) => !query || (release.subject_name || '').toLowerCase().includes(query))
      .slice()
      .sort((a, b) => {
        const diff = new Date(b.created_at || 0) - new Date(a.created_at || 0);
        return sortOrder === 'newest' ? diff : -diff;
      });
  }, [allReleases, attachedIds, typeFilter, sortOrder, search]);

  const attach = async (release) => {
    setBusyId(release.id);
    setError('');
    try {
      await api.post(`/contributor/releases/${release.id}/attach`, { upload_ids: [uploadId] });
      setAttached((current) => [...current, release]);
      onChanged?.();
    } catch {
      setError('Failed to attach release.');
    } finally {
      setBusyId(null);
    }
  };

  const detach = async (release) => {
    setBusyId(release.id);
    setError('');
    try {
      await api.delete(`/contributor/releases/${release.id}/uploads/${uploadId}`);
      setAttached((current) => current.filter((existing) => existing.id !== release.id));
      onChanged?.();
    } catch {
      setError('Failed to remove release.');
    } finally {
      setBusyId(null);
    }
  };

  const createRelease = async () => {
    if (!form.document || !form.subject_name.trim()) return;
    setSaving(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('document', form.document);
      formData.append('subject_name', form.subject_name.trim());
      formData.append('type', form.type);
      if (form.type === 'model') {
        if (form.model_ethnicity) formData.append('model_ethnicity', form.model_ethnicity);
        if (form.model_age_range) formData.append('model_age_range', form.model_age_range);
        if (form.model_gender) formData.append('model_gender', form.model_gender);
      }
      // Creating from the submit form always covers THIS upload.
      formData.append('upload_ids[]', uploadId);

      const { data } = await api.post('/contributor/releases', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      const created = data.release;
      setAttached((current) => [...current, created]);
      setAllReleases((current) => [created, ...current]);
      setCreateOpen(false);
      setForm(EMPTY_FORM);
      onChanged?.();
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Failed to create release.');
    } finally {
      setSaving(false);
    }
  };

  const typeBadge = (type) => (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ring-inset ${
      type === 'model' ? 'bg-violet-50 text-violet-700 ring-violet-200' : 'bg-blue-50 text-blue-700 ring-blue-200'
    }`}>
      {type}
    </span>
  );

  return (
    <div className="rounded-xl border border-slate-200 p-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="text-[15px] font-bold text-slate-900">Releases</span>
          <a
            href="/contributor/legal-forms"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 text-xs font-semibold text-blue-600 hover:underline"
          >
            What is this? <ExternalLink className="h-3 w-3" />
          </a>
        </div>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          aria-label={open ? 'Collapse releases' : 'Expand releases'}
          className="text-slate-400 hover:text-slate-700"
        >
          {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
      </div>

      {open && (
        <div className="mt-3">
          {createOpen ? (
            <div className="space-y-4">
              <h4 className="text-base font-bold text-slate-900">Create new release</h4>

              <div className="flex items-center justify-between gap-3">
                <span className={`truncate text-sm ${form.document ? 'text-slate-900' : 'text-slate-500'}`}>
                  {form.document ? form.document.name : (
                    <>No file selected <span className="text-rose-500">*</span></>
                  )}
                </span>
                <label className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-slate-900 px-4 py-1.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-50">
                  <UploadIcon className="h-3.5 w-3.5" /> Upload
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    hidden
                    onChange={(event) => setForm((current) => ({ ...current, document: event.target.files?.[0] || null }))}
                  />
                </label>
              </div>

              <div>
                <input
                  type="text"
                  value={form.subject_name}
                  maxLength={225}
                  onChange={(event) => setForm((current) => ({ ...current, subject_name: event.target.value }))}
                  placeholder="Release name (for your reference) *"
                  className="w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-[15px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-900"
                />
                <p className="mt-1 text-right text-xs text-slate-400">{form.subject_name.length}/225</p>
              </div>

              <div>
                <span className="mb-1.5 block text-sm text-slate-500">Release type</span>
                <div className="grid grid-cols-2 gap-2">
                  {['model', 'property'].map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setForm((current) => ({ ...current, type }))}
                      className={`rounded-lg border px-3 py-2 text-sm font-semibold capitalize transition ${
                        form.type === type ? 'border-blue-500 text-blue-600' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {form.type === type ? '✓ ' : ''}{type}
                    </button>
                  ))}
                </div>
              </div>

              {form.type === 'model' && (
                <>
                  <UnderlineSelect
                    ariaLabel="Model ethnicity"
                    value={form.model_ethnicity}
                    onChange={(event) => setForm((current) => ({ ...current, model_ethnicity: event.target.value }))}
                  >
                    <option value="">Model ethnicity</option>
                    {MODEL_ETHNICITIES.map((option) => <option key={option} value={option}>{option}</option>)}
                  </UnderlineSelect>

                  <UnderlineSelect
                    ariaLabel="Model age"
                    value={form.model_age_range}
                    onChange={(event) => setForm((current) => ({ ...current, model_age_range: event.target.value }))}
                  >
                    <option value="">Model age</option>
                    {MODEL_AGE_RANGES.map((option) => <option key={option} value={option}>{option}</option>)}
                  </UnderlineSelect>
                  {form.model_age_range === 'Under 18' && (
                    <p className="text-xs font-medium text-amber-700">
                      Models under 18 need a Minor Release signed by a parent or legal guardian.
                    </p>
                  )}

                  <UnderlineSelect
                    ariaLabel="Model gender"
                    value={form.model_gender}
                    onChange={(event) => setForm((current) => ({ ...current, model_gender: event.target.value }))}
                  >
                    <option value="">Model gender</option>
                    {MODEL_GENDERS.map((option) => <option key={option} value={option}>{option}</option>)}
                  </UnderlineSelect>
                </>
              )}

              <a
                href={paperFormFor(form)}
                target="_blank"
                rel="noreferrer"
                className="block text-center text-sm font-semibold text-blue-600 hover:underline"
              >
                Download paper form
              </a>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={createRelease}
                  disabled={saving || !form.document || !form.subject_name.trim()}
                  className="w-full rounded-full bg-rose-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-rose-600 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => { setCreateOpen(false); setForm(EMPTY_FORM); }}
                  disabled={saving}
                  className="w-full rounded-full border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="text-sm font-semibold text-blue-600 hover:underline"
              >
                Create a new release
              </button>

              {attached.length === 0 ? (
                <p className="py-4 text-center text-sm text-slate-600">There are no attached releases.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {attached.map((release) => (
                    <li key={release.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2">
                      {typeBadge(release.type)}
                      <span className="min-w-0 flex-1 truncate text-sm font-medium text-slate-800" title={release.subject_name}>
                        {release.subject_name}
                      </span>
                      {release.document_url && (
                        <a href={release.document_url} target="_blank" rel="noreferrer" aria-label="View document" className="text-slate-400 hover:text-slate-700">
                          <FileText className="h-4 w-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => detach(release)}
                        disabled={busyId === release.id}
                        aria-label={`Remove ${release.subject_name}`}
                        className="text-slate-400 transition hover:text-rose-600 disabled:opacity-50"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-2 space-y-3">
                <UnderlineSelect ariaLabel="Filter releases" value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)}>
                  <option value="all">All releases</option>
                  <option value="model">Model releases</option>
                  <option value="property">Property releases</option>
                </UnderlineSelect>

                <UnderlineSelect ariaLabel="Sort releases" value={sortOrder} onChange={(event) => setSortOrder(event.target.value)}>
                  <option value="newest">Newest</option>
                  <option value="oldest">Oldest</option>
                </UnderlineSelect>

                <div className="flex">
                  <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search"
                    aria-label="Search releases"
                    className="min-w-0 flex-1 rounded-l-lg border border-slate-300 px-3 py-2 text-sm outline-none focus:border-blue-400"
                  />
                  <span className="flex items-center rounded-r-lg bg-rose-500 px-3 text-white" aria-hidden="true">
                    <Search className="h-4 w-4" />
                  </span>
                </div>
              </div>

              <div className="mt-3">
                {loadingList ? (
                  <p className="py-3 text-center text-sm text-slate-400">Loading releases…</p>
                ) : availableReleases.length > 0 ? (
                  <ul className="space-y-2">
                    {availableReleases.map((release) => (
                      <li key={release.id} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
                        {typeBadge(release.type)}
                        <span className="min-w-0 flex-1 truncate text-sm text-slate-700" title={release.subject_name}>
                          {release.subject_name}
                        </span>
                        <button
                          type="button"
                          onClick={() => attach(release)}
                          disabled={busyId === release.id}
                          className="shrink-0 rounded-full border border-slate-900 px-3 py-1 text-xs font-semibold text-slate-900 transition hover:bg-slate-900 hover:text-white disabled:opacity-50"
                        >
                          {busyId === release.id ? '…' : 'Attach'}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <p className="py-4 text-center text-sm font-bold text-slate-900">You have no more releases</p>
              </div>
            </>
          )}

          {error && <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
        </div>
      )}
    </div>
  );
}
