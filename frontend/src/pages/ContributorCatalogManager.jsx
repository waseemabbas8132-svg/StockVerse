import { useEffect, useMemo, useState } from 'react';
import { Loader2, Save, Search } from 'lucide-react';
import api from '../services/api';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import KeywordMenuButton from '../components/KeywordMenuButton';
import Pagination from '../components/customer/Pagination';
import ReviewStatusBadge from '../components/ReviewStatusBadge';
import Toast from '../components/Toast';
import './ContributorDashboard.css';

const splitKeywords = (value) => (value || '').split(',').map((part) => part.trim()).filter(Boolean);

const CATEGORIES = [
  'Nature', 'Animals', 'People', 'Business', 'Food',
  'Technology', 'Travel', 'Architecture', 'Transportation', 'Backgrounds',
];

const MEDIA_FILTERS = ['All', 'Images', 'Videos', 'Illustrations', 'Vectors'];
const MEDIA_FILTER_TO_TYPE = { Images: 'image', Videos: 'video', Illustrations: 'illustration', Vectors: 'vector' };
const PAGE_SIZE = 50;

/**
 * Shutterstock's "Catalog manager": edit title/category/keywords/description
 * across many assets at once, spreadsheet-style, then save every change in
 * one request — instead of opening each asset's drawer individually.
 */
export default function ContributorCatalogManager() {
  const [rows, setRows] = useState([]);
  const [edits, setEdits] = useState({}); // { [uploadId]: { field: value, ... } }
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [mediaFilter, setMediaFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });

  const fetchRows = async () => {
    setLoading(true);
    try {
      const { data } = await api.get('/contributor/catalog');
      setRows(data.items || []);
      setEdits({});
    } catch (error) {
      console.error('Failed to load catalog', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchRows(); }, []);

  const setField = (uploadId, field, value) => {
    setEdits((current) => ({
      ...current,
      [uploadId]: { ...current[uploadId], [field]: value },
    }));
  };

  const valueFor = (row, field) => edits[row.id]?.[field] ?? row[field] ?? '';
  const isDirty = (id) => Boolean(edits[id] && Object.keys(edits[id]).length > 0);
  const dirtyCount = Object.keys(edits).filter((id) => isDirty(Number(id))).length;

  // Same Copy/Paste/Clear behavior as the chip-based Keywords menu in the
  // submit forms, adapted for this row's raw comma-separated string field
  // instead of an array of chips. Paste MERGES into whatever's already
  // there (deduped) rather than replacing it — non-destructive, matching
  // the chip system's add-without-wiping behavior.
  const copyRowKeywords = async (row) => {
    try {
      await navigator.clipboard.writeText(valueFor(row, 'keywords'));
      setToast({ visible: true, type: 'success', message: `Copied keywords for "${row.filename}".` });
    } catch {
      setToast({ visible: true, type: 'error', message: 'Could not access the clipboard.' });
    }
  };

  const pasteRowKeywords = async (row) => {
    try {
      const pasted = splitKeywords(await navigator.clipboard.readText());
      if (pasted.length === 0) {
        setToast({ visible: true, type: 'error', message: 'The clipboard has no comma-separated keywords.' });
        return;
      }
      const merged = splitKeywords(valueFor(row, 'keywords'));
      pasted.forEach((keyword) => { if (!merged.includes(keyword)) merged.push(keyword); });
      setField(row.id, 'keywords', merged.join(', '));
      setToast({ visible: true, type: 'success', message: `Added ${pasted.length} keyword${pasted.length === 1 ? '' : 's'} from the clipboard.` });
    } catch {
      setToast({ visible: true, type: 'error', message: 'Could not read the clipboard — allow clipboard access and try again.' });
    }
  };

  const clearRowKeywords = (row) => setField(row.id, 'keywords', '');

  const filteredRows = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      const matchesMedia = mediaFilter === 'All' || row.content_type === MEDIA_FILTER_TO_TYPE[mediaFilter];
      const matchesSearch = !query || [row.filename, row.title, row.keywords, row.category]
        .some((field) => (field || '').toLowerCase().includes(query));
      return matchesMedia && matchesSearch;
    });
  }, [rows, mediaFilter, searchQuery]);

  // Any change to which rows are in view means "page 1" of the new set, not
  // wherever the contributor had scrolled to on the previous filter/search.
  useEffect(() => { setPage(1); }, [mediaFilter, searchQuery]);

  const lastPage = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const pagedRows = useMemo(
    () => filteredRows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [filteredRows, page]
  );

  const saveChanges = async () => {
    const rowsToSave = Object.entries(edits)
      .filter(([, patch]) => Object.keys(patch).length > 0)
      .map(([uploadId, patch]) => ({ upload_id: Number(uploadId), ...patch }));

    if (rowsToSave.length === 0) return;

    setSaving(true);
    try {
      const { data } = await api.post('/contributor/catalog/bulk-update', { rows: rowsToSave });
      setToast({ visible: true, type: 'success', message: data.message });
      await fetchRows();
    } catch (error) {
      setToast({ visible: true, type: 'error', message: error.response?.data?.message || 'Failed to save changes.' });
    } finally {
      setSaving(false);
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
                <h1>Catalog Manager</h1>
                <p className="mt-1 text-sm text-slate-500">Edit title, category, and keywords across many assets at once, then save everything in one go.</p>
              </div>
              <button
                type="button"
                onClick={saveChanges}
                disabled={saving || dirtyCount === 0}
                className="flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {saving ? 'Saving…' : dirtyCount > 0 ? `Save ${dirtyCount} change${dirtyCount === 1 ? '' : 's'}` : 'No changes'}
              </button>
            </div>

            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {MEDIA_FILTERS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setMediaFilter(option)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      mediaFilter === option
                        ? 'bg-slate-900 text-white shadow-sm'
                        : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search filename, title, keyword, category…"
                  className="w-full rounded-full border border-slate-200 bg-white py-2 pl-9 pr-4 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-100"
                />
              </div>
            </div>

            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 6 }, (_, index) => (
                  <div key={index} className="h-16 animate-pulse rounded-xl bg-slate-100" />
                ))}
              </div>
            ) : filteredRows.length === 0 ? (
              <div className="empty-portfolio-state">
                <h2>{rows.length === 0 ? 'No assets uploaded yet.' : 'No assets match your filters.'}</h2>
              </div>
            ) : (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full min-w-[900px] border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                      <th className="w-16 px-4 py-3"></th>
                      <th className="min-w-[160px] px-3 py-3">Filename</th>
                      <th className="min-w-[180px] px-3 py-3">Title</th>
                      <th className="min-w-[150px] px-3 py-3">Category</th>
                      <th className="min-w-[220px] px-3 py-3">Keywords</th>
                      <th className="w-32 px-3 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRows.map((row) => (
                      <tr
                        key={row.id}
                        className={`border-b border-slate-100 align-top transition last:border-0 ${isDirty(row.id) ? 'bg-amber-50/60' : 'hover:bg-slate-50/60'}`}
                      >
                        <td className="px-4 py-3">
                          <div className="h-12 w-12 overflow-hidden rounded-lg bg-slate-100">
                            {row.thumbnail_url && <img src={row.thumbnail_url} alt={row.filename} className="h-full w-full object-cover" loading="lazy" />}
                          </div>
                        </td>
                        <td className="max-w-[160px] truncate px-3 py-3 font-medium text-slate-700" title={row.filename}>
                          {row.filename}
                        </td>
                        <td className="px-3 py-3">
                          <input
                            value={valueFor(row, 'title')}
                            onChange={(event) => setField(row.id, 'title', event.target.value)}
                            placeholder="Add a title…"
                            className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-sm outline-none transition hover:border-slate-200 focus:border-blue-300 focus:bg-white focus:ring-2 focus:ring-blue-100"
                          />
                        </td>
                        <td className="px-3 py-3">
                          <select
                            value={valueFor(row, 'category')}
                            onChange={(event) => setField(row.id, 'category', event.target.value)}
                            className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-sm outline-none transition hover:border-slate-200 focus:border-blue-300 focus:bg-white focus:ring-2 focus:ring-blue-100"
                          >
                            <option value="">Select…</option>
                            {CATEGORIES.map((category) => (
                              <option key={category} value={category}>{category}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex items-center gap-1">
                            <input
                              value={valueFor(row, 'keywords')}
                              onChange={(event) => setField(row.id, 'keywords', event.target.value)}
                              placeholder="comma, separated, keywords"
                              className="w-full rounded-lg border border-transparent bg-transparent px-2 py-1.5 text-sm outline-none transition hover:border-slate-200 focus:border-blue-300 focus:bg-white focus:ring-2 focus:ring-blue-100"
                            />
                            <KeywordMenuButton
                              keywordCount={splitKeywords(valueFor(row, 'keywords')).length}
                              onCopy={() => copyRowKeywords(row)}
                              onPaste={() => pasteRowKeywords(row)}
                              onClear={() => clearRowKeywords(row)}
                            />
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <ReviewStatusBadge status={row.review_status} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {!loading && filteredRows.length > 0 && (
              <Pagination page={page} lastPage={lastPage} onChange={setPage} />
            )}
          </main>

          <ContributorFooter />
        </div>
      </div>

      <Toast
        type={toast.type}
        message={toast.message}
        visible={toast.visible}
        onClose={() => setToast((current) => ({ ...current, visible: false }))}
      />
    </div>
  );
}
