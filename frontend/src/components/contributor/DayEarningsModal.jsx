import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Film, Image as ImageIcon, X } from 'lucide-react';
import api from '../../services/api';

const CATEGORY_TABS = [
  { key: 'subscriptions', label: 'Subscriptions' },
  { key: 'on_demand', label: 'On demand' },
  { key: 'enhanced', label: 'Enhanced' },
  { key: 'single_other', label: 'Single & other' },
  { key: 'cart_sales', label: 'Cart sales' },
  { key: 'clip_packs', label: 'Clip packs' },
  { key: 'enhanced_video', label: 'Enhanced video' },
];

const PAGE_SIZE = 20;
const money = (value) => `Rs. ${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatDate = (isoDate) => { const [y, m, d] = isoDate.split('-'); return `${m}/${d}/${y}`; };

/**
 * "Assets licensed on {date}" drill-down — opened by clicking a day row on
 * the Earnings summary table. Only single_other/cart_sales ever have
 * entries (see ContributorEarningController::day()'s docblock); the rest
 * are real tabs that just stay at 0 since we don't track those license
 * tiers.
 */
export default function DayEarningsModal({ date, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('single_other');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get('/contributor/earnings/day', { params: { date } })
      .then((response) => {
        if (cancelled) return;
        setData(response.data);
        const firstActive = CATEGORY_TABS.find((item) => response.data.categories?.[item.key] > 0)?.key || 'subscriptions';
        setTab(firstActive);
        setPage(1);
      })
      .catch((error) => console.error('Failed to load day earnings', error))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [date]);

  const assets = data?.assets || [];
  const filtered = useMemo(() => assets.filter((asset) => asset.category === tab), [assets, tab]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-4 animate-fadeIn"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div className="mt-10 w-full max-w-5xl rounded-2xl bg-white shadow-2xl animate-scaleIn" onClick={(event) => event.stopPropagation()}>
        <div className="flex items-center justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-1">
            <h2 className="text-lg font-bold text-slate-900">Assets licensed on {formatDate(date)}</h2>
            <span className="text-sm text-slate-400">Daily earnings <span className="font-bold text-slate-800">{money(data?.total_earnings)}</span></span>
            <span className="text-sm text-slate-400">Daily downloads <span className="font-bold text-slate-800">{data?.total_downloads ?? 0}</span></span>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-6 py-3">
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {CATEGORY_TABS.map((item) => {
              const count = data?.categories?.[item.key] ?? 0;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => { setTab(item.key); setPage(1); }}
                  className={`text-sm font-semibold ${active ? 'text-slate-900' : 'text-sky-600 hover:text-sky-700'}`}
                >
                  {item.label} ({count})
                </button>
              );
            })}
          </div>

          {filtered.length > 0 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((current) => current - 1)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="rounded-lg border border-slate-200 px-3 py-1 text-sm font-semibold text-slate-700">{page}</span>
              <button
                type="button"
                disabled={page >= pageCount}
                onClick={() => setPage((current) => current + 1)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <span className="text-sm text-slate-500">of {pageCount}</span>
            </div>
          )}
        </div>

        <div className="max-h-[60vh] overflow-y-auto">
          {loading ? (
            <div className="space-y-3 p-6">
              {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-14 animate-pulse rounded-xl bg-slate-100" />)}
            </div>
          ) : paged.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-400">No assets in this category.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs text-slate-400">
                  <th className="px-6 py-3 font-medium">Asset ID</th>
                  <th className="px-6 py-3 font-medium">Daily product downloads</th>
                  <th className="px-6 py-3 font-medium">Daily product earnings</th>
                </tr>
              </thead>
              <tbody>
                {paged.map((asset) => (
                  <tr key={asset.upload_id} className="border-b border-slate-50 last:border-b-0">
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-3">
                        {asset.thumbnail_url ? (
                          <img src={asset.thumbnail_url} alt={asset.title} className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-slate-200" />
                        ) : (
                          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                            {asset.content_type === 'video' ? <Film className="h-4 w-4" /> : <ImageIcon className="h-4 w-4" />}
                          </span>
                        )}
                        <div>
                          <p className="font-bold text-slate-900">{asset.upload_id}</p>
                          <p className="text-xs capitalize text-slate-400">{asset.content_type}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-3">{asset.downloads}</td>
                    <td className="px-6 py-3">{money(asset.earnings)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
