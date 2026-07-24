import { useEffect, useState } from 'react';
import { Film, Image as ImageIcon, Search } from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';

const SOURCE_STYLES = {
  purchase: 'bg-emerald-50 text-emerald-700',
  'plan-pool': 'bg-blue-50 text-blue-700',
  free: 'bg-violet-50 text-violet-700',
};

/** How the customer unlocked this content — a direct purchase, their plan's shared pool, or the free trial. */
function sourceOf(order) {
  if (Number(order.amount) > 0) return 'purchase';
  if (order.payment_method === 'plan-pool') return 'plan-pool';
  return 'free';
}

/**
 * Admin view of every content unlock (download) — content-focused with
 * thumbnails and how it was unlocked. The money side lives on the separate
 * Orders page.
 */
export default function AdminDownloadsPage() {
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get('/admin/orders', {
      params: {
        page,
        type: 'downloads',
        ...(query ? { q: query } : {}),
      },
    })
      .then((response) => {
        if (cancelled) return;
        setOrders(response.data.data || []);
        setMeta(response.data.meta || { current_page: 1, last_page: 1, total: 0 });
      })
      .catch((error) => console.error('Failed to load admin downloads', error))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [page, query]);

  return (
    <AdminLayout title="Downloads" subtitle={`${meta.total} content unlock${meta.total === 1 ? '' : 's'} · purchases, plan-pool, and free-trial`}>
      <div className="mx-auto max-w-7xl">
        <div className="mt-5">
          <form
            className="relative max-w-md"
            onSubmit={(event) => { event.preventDefault(); setPage(1); setQuery(event.target.elements.q.value.trim()); }}
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input name="q" defaultValue={query} placeholder="Search customer, contributor, or content…" className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-sky-300 focus:ring-2 focus:ring-sky-100" />
          </form>
        </div>

        <div className="mt-5 overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-400">
                {['Content', 'Customer', 'Contributor', 'Unlocked via', 'Plan', 'Downloads used', 'Date'].map((header) => (
                  <th key={header} className="px-4 py-3 font-semibold">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">Loading…</td></tr>
              ) : orders.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-10 text-center text-slate-400">No downloads yet.</td></tr>
              ) : orders.map((order) => {
                const source = sourceOf(order);
                return (
                  <tr key={order.id} className="border-b border-slate-50 hover:bg-slate-50/60">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        {order.image?.image_url ? (
                          <img src={order.image.image_url} alt={order.image?.title} className="h-11 w-16 shrink-0 rounded-lg object-cover ring-1 ring-slate-200" loading="lazy" />
                        ) : (
                          <span className="flex h-11 w-16 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                            {order.image?.content_type === 'video' ? <Film className="h-4 w-4" /> : <ImageIcon className="h-4 w-4" />}
                          </span>
                        )}
                        <div className="min-w-0">
                          <p className="max-w-[180px] truncate font-medium capitalize text-slate-800" title={order.image?.title}>{order.image?.title}</p>
                          <p className="text-[11px] uppercase text-slate-400">{order.image?.content_type}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">{order.customer || '—'}</td>
                    <td className="px-4 py-3">{order.contributor}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${SOURCE_STYLES[source]}`}>
                        {source === 'purchase' ? 'Purchase' : source === 'plan-pool' ? 'Plan Pool' : 'Free Trial'}
                      </span>
                    </td>
                    <td className="px-4 py-3">{order.plan?.name}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      {order.download_count ?? 0} used
                      {order.downloads_remaining !== null && ` · ${order.downloads_remaining} left`}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">{new Date(order.created_at).toLocaleDateString()}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {meta.last_page > 1 && (
          <div className="mt-4 flex items-center justify-center gap-3 text-sm">
            <button type="button" disabled={page <= 1} onClick={() => setPage((current) => current - 1)} className="rounded-full bg-white px-4 py-2 font-semibold ring-1 ring-slate-200 disabled:opacity-40">Previous</button>
            <span className="text-slate-500">Page {meta.current_page} of {meta.last_page}</span>
            <button type="button" disabled={page >= meta.last_page} onClick={() => setPage((current) => current + 1)} className="rounded-full bg-white px-4 py-2 font-semibold ring-1 ring-slate-200 disabled:opacity-40">Next</button>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
