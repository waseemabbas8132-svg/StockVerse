import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';

const PAYMENT_STATUSES = ['', 'pending', 'processing', 'paid', 'failed', 'cancelled', 'refunded'];

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, last_page: 1, total: 0 });
  const [query, setQuery] = useState('');
  const [paymentStatus, setPaymentStatus] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get('/admin/orders', {
      params: {
        page,
        type: 'payments',
        ...(query ? { q: query } : {}),
        ...(paymentStatus ? { payment_status: paymentStatus } : {}),
      },
    })
      .then((response) => {
        if (cancelled) return;
        setOrders(response.data.data || []);
        setMeta(response.data.meta || { current_page: 1, last_page: 1, total: 0 });
      })
      .catch((error) => console.error('Failed to load admin orders', error))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [page, query, paymentStatus]);

  return (
    <AdminLayout title="Orders" subtitle={`${meta.total} paid order${meta.total === 1 ? '' : 's'} · payments only — see Downloads for content unlocks`}>
      <div className="mx-auto max-w-7xl">
        {/* Filters */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <form
            className="relative flex-1 min-w-[220px]"
            onSubmit={(event) => { event.preventDefault(); setPage(1); setQuery(event.target.elements.q.value.trim()); }}
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input name="q" defaultValue={query} placeholder="Search customer, contributor, image, transaction, reference…" className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-sky-300 focus:ring-2 focus:ring-sky-100" />
          </form>
          <select
            value={paymentStatus}
            onChange={(event) => { setPage(1); setPaymentStatus(event.target.value); }}
            className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none"
          >
            {PAYMENT_STATUSES.map((status) => (
              <option key={status || 'all'} value={status}>{status ? status : 'All payment statuses'}</option>
            ))}
          </select>
        </div>

        {/* Table */}
        <div className="mt-5 overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-slate-100 text-[11px] uppercase tracking-wide text-slate-400">
                {['Reference', 'Customer', 'Contributor', 'Image', 'Plan', 'Amount', 'Gateway', 'Transaction', 'Payment', 'Order', 'Created', 'Paid'].map((header) => (
                  <th key={header} className="px-4 py-3 font-semibold">{header}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={12} className="px-4 py-10 text-center text-slate-400">Loading…</td></tr>
              ) : orders.length === 0 ? (
                <tr><td colSpan={12} className="px-4 py-10 text-center text-slate-400">No orders found.</td></tr>
              ) : orders.map((order) => (
                <tr key={order.id} className="border-b border-slate-50 hover:bg-slate-50/60">
                  <td className="px-4 py-3 font-mono text-xs">{order.merchant_reference}</td>
                  <td className="px-4 py-3">{order.customer || '—'}</td>
                  <td className="px-4 py-3">{order.contributor}</td>
                  <td className="max-w-[160px] truncate px-4 py-3 capitalize" title={order.image?.title}>{order.image?.title}</td>
                  <td className="px-4 py-3">{order.plan?.name}</td>
                  <td className="px-4 py-3 font-semibold">{order.currency === 'PKR' ? 'Rs. ' : '$'}{Number(order.total).toLocaleString()}</td>
                  <td className="px-4 py-3">{order.payment_method}</td>
                  <td className="px-4 py-3 font-mono text-xs">{order.transaction_id || '—'}</td>
                  <td className="px-4 py-3">
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      order.payment_status === 'paid' ? 'bg-emerald-50 text-emerald-700'
                        : order.payment_status === 'failed' ? 'bg-rose-50 text-rose-700'
                          : 'bg-amber-50 text-amber-700'
                    }`}>
                      {order.payment_status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs">{order.order_status}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{new Date(order.created_at).toLocaleDateString()}</td>
                  <td className="px-4 py-3 text-xs text-slate-500">{order.paid_at ? new Date(order.paid_at).toLocaleDateString() : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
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
