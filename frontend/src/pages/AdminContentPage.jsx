import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Film, Image as ImageIcon, RefreshCw, Search, Trash2, X } from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';
import ReviewStatusBadge from '../components/ReviewStatusBadge';
import { formatBytes, formatDuration } from '../utils/videoValidation';

const TYPE_FILTERS = [
  { value: '', label: 'All content' },
  { value: 'image', label: 'Images' },
  { value: 'illustration', label: 'Illustrations' },
  { value: 'vector', label: 'Vectors' },
  { value: 'video', label: 'Videos' },
];

const STATUS_FILTERS = [
  { value: '', label: 'Any status' },
  { value: 'pending', label: 'Pending' },
  { value: 'manual_review', label: 'Manual Review' },
  { value: 'published', label: 'Live in Marketplace' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'removed', label: 'Removed' },
];

/**
 * Admin moderation console: browse every contributor upload (images + videos),
 * preview videos inline, inspect AI scores/metadata, approve, reject with a
 * reason, override the AI verdict, or re-queue the AI review.
 */
export default function AdminContentPage() {
  const [searchParams] = useSearchParams();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, last_page: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [type, setType] = useState('');
  // Pre-filled when arriving from the dashboard's "needs attention" banner
  // or an admin alert (e.g. "needs manual review").
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [query, setQuery] = useState(searchParams.get('search') || '');
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(null); // detail record for the modal
  const [acting, setActing] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [banner, setBanner] = useState(null);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get('/admin/content', {
        params: {
          page,
          ...(type ? { type } : {}),
          ...(status ? { status } : {}),
          ...(query ? { search: query } : {}),
        },
      });
      setItems(response.data.items || []);
      setMeta({
        page: response.data.page || 1,
        last_page: response.data.last_page || 1,
        total: response.data.total || 0,
      });
    } catch (error) {
      console.error('Failed to load admin content', error);
    } finally {
      setLoading(false);
    }
  }, [page, type, status, query]);

  useEffect(() => { fetchItems(); }, [fetchItems]);

  const openDetail = async (item) => {
    setRejectReason('');
    try {
      const response = await api.get(`/admin/content/${item.id}`);
      setActive(response.data);
    } catch {
      setActive(item);
    }
  };

  const act = async (action, payload = {}) => {
    if (!active) return;
    setActing(true);
    const actedId = active.id;
    try {
      const response = await api.post(`/admin/content/${actedId}/${action}`, payload);
      setBanner({ type: 'success', text: response.data.message });
      setActive(null);

      if (action === 'approve' || action === 'reject' || action === 'remove') {
        // Reviewed content leaves the current view immediately — the admin
        // just acted on it, so it shouldn't linger on screen. A refetch
        // wouldn't help here: under "All content"/"Any status" the item
        // still matches the filter and would just come right back.
        setItems((current) => current.filter((item) => item.id !== actedId));
        setMeta((current) => ({ ...current, total: Math.max(0, current.total - 1) }));
      } else {
        await fetchItems();
      }
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Action failed.' });
    } finally {
      setActing(false);
    }
  };

  const review = active?.review || {};

  return (
    <AdminLayout title="Content Moderation" subtitle={`${meta.total} item${meta.total === 1 ? '' : 's'} total`}>
      <div className="mx-auto max-w-7xl">
        {banner && (
          <div className={`mt-4 rounded-xl px-4 py-3 text-sm font-medium ${banner.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
            {banner.text}
            <button type="button" className="float-right font-bold" onClick={() => setBanner(null)}>×</button>
          </div>
        )}

        {/* Filters */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <form
            className="relative min-w-[220px] flex-1"
            onSubmit={(event) => { event.preventDefault(); setPage(1); setQuery(event.target.elements.q.value.trim()); }}
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input name="q" defaultValue={query} placeholder="Search filename, title, keyword, contributor email…" className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-sky-300 focus:ring-2 focus:ring-sky-100" />
          </form>
          <select value={type} onChange={(event) => { setPage(1); setType(event.target.value); }} className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none">
            {TYPE_FILTERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }} className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none">
            {STATUS_FILTERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>

        {/* Grid */}
        {loading ? (
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => (
              <div key={index} className="h-64 animate-pulse rounded-2xl bg-white ring-1 ring-slate-100" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="mt-16 text-center text-sm text-slate-400">No content matches these filters.</p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openDetail(item)}
                className="group overflow-hidden rounded-2xl bg-white text-left shadow-sm ring-1 ring-slate-200 transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="relative h-40 overflow-hidden bg-slate-100">
                  <img
                    src={item.thumbnail_url || item.file_url}
                    alt={item.filename}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    loading="lazy"
                  />
                  <span className="absolute left-2 top-2 flex items-center gap-1 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold uppercase text-white">
                    {item.content_type === 'video' ? <Film className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}
                    {item.content_type}
                  </span>
                  {item.content_type === 'video' && item.duration != null && (
                    <span className="absolute bottom-2 right-2 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {formatDuration(item.duration)}
                    </span>
                  )}
                </div>
                <div className="space-y-1.5 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <ReviewStatusBadge status={item.review_status} score={item.overall_score} />
                    {item.overall_score != null && (
                      <span className="text-xs font-bold text-slate-700">{item.overall_score}</span>
                    )}
                  </div>
                  <p className="truncate text-xs font-semibold text-slate-800" title={item.filename}>{item.title || item.filename}</p>
                  <p className="truncate text-[11px] text-slate-400">{item.contributor?.email}</p>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* Pagination */}
        {meta.last_page > 1 && (
          <div className="mt-6 flex items-center justify-center gap-3">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 disabled:opacity-40">Previous</button>
            <span className="text-xs text-slate-500">Page {meta.page} of {meta.last_page}</span>
            <button type="button" disabled={page >= meta.last_page} onClick={() => setPage(page + 1)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 disabled:opacity-40">Next</button>
          </div>
        )}
      </div>

      {/* Detail / moderation modal */}
      {active && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => !acting && setActive(null)} />
          <div className="relative flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-white shadow-2xl animate-scaleIn lg:flex-row">
            <div className="flex flex-1 items-center justify-center bg-slate-950">
              {active.content_type === 'video' ? (
                <video
                  src={active.file_url}
                  poster={active.preview_image_url || active.thumbnail_url || undefined}
                  controls
                  muted
                  playsInline
                  preload="metadata"
                  className="max-h-[50vh] w-full lg:max-h-[80vh]"
                />
              ) : (
                <img src={active.file_url} alt={active.filename} className="max-h-[50vh] w-full object-contain lg:max-h-[80vh]" />
              )}
            </div>

            <div className="w-full shrink-0 overflow-y-auto lg:w-96">
              <div className="flex items-start justify-between gap-2 px-5 pt-5">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-slate-900">{active.title || active.filename}</h2>
                  <p className="text-xs text-slate-400">{active.contributor?.name} · {active.contributor?.email}</p>
                </div>
                <button type="button" onClick={() => setActive(null)} className="rounded-full p-2 text-slate-400 hover:bg-slate-100" aria-label="Close">
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="space-y-4 px-5 pb-6 pt-4">
                <div className="rounded-2xl bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <ReviewStatusBadge status={active.review_status} score={active.overall_score} />
                    {active.overall_score != null && (
                      <p className="text-xl font-extrabold text-slate-900">{active.overall_score}<span className="text-xs font-semibold text-slate-400">/100</span></p>
                    )}
                  </div>
                  {(review.reasons || []).length > 0 && (
                    <ul className="mt-3 space-y-1">
                      {review.reasons.map((reason) => (
                        <li key={reason} className="text-xs font-medium text-rose-600">• {reason}</li>
                      ))}
                    </ul>
                  )}
                  {active.admin_override && (
                    <p className="mt-3 rounded-lg bg-violet-50 px-3 py-2 text-[11px] font-medium text-violet-700">
                      Admin override: {active.admin_override.decision} (AI said {active.admin_override.ai_status})
                    </p>
                  )}
                </div>

                <dl className="grid grid-cols-2 gap-2">
                  {[
                    ['Type', active.content_type],
                    ['Size', formatBytes(active.size)],
                    ...(active.content_type === 'video' ? [
                      ['Resolution', active.width && active.height ? `${active.width}×${active.height}` : '—'],
                      ['FPS', active.fps != null ? Math.round(active.fps) : '—'],
                      ['Duration', formatDuration(active.duration)],
                      ['Codec', (active.codec || '—').toUpperCase()],
                      ['Bitrate', active.bitrate ? `${(active.bitrate / 1_000_000).toFixed(1)} Mbps` : '—'],
                      ['Audio', active.has_audio == null ? '—' : (active.has_audio ? 'Detected' : 'Silent')],
                    ] : []),
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-xl bg-slate-50 px-3 py-2">
                      <dt className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
                      <dd className="mt-0.5 truncate text-sm font-semibold capitalize text-slate-900">{value}</dd>
                    </div>
                  ))}
                </dl>

                <div>
                  <textarea
                    value={rejectReason}
                    onChange={(event) => setRejectReason(event.target.value)}
                    rows={2}
                    placeholder={
                      active.review_status === 'published'
                        ? 'Reason for removal (sent to the contributor)…'
                        : 'Rejection reason (sent to the contributor)…'
                    }
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-sky-300 focus:ring-2 focus:ring-sky-100"
                  />

                  {active.review_status === 'published' ? (
                    // Already live — Approve/Reject don't apply; this is the
                    // one action that makes sense: pull it off the marketplace.
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => act('remove', { reason: rejectReason || undefined })}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full bg-slate-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:opacity-50"
                    >
                      <Trash2 className="h-4 w-4" /> Remove from Marketplace
                    </button>
                  ) : (
                    <div className="mt-2 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => act('approve')}
                        className="flex items-center justify-center gap-1.5 rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
                      >
                        <Check className="h-4 w-4" /> Approve
                      </button>
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => act('reject', { reason: rejectReason || undefined })}
                        className="flex items-center justify-center gap-1.5 rounded-full bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-500 disabled:opacity-50"
                      >
                        <X className="h-4 w-4" /> Reject
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => act('retry-review')}
                    className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw className="h-4 w-4" /> Re-run AI review
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
