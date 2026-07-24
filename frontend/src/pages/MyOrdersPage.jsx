import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import api from '../services/api';
import CustomerSidebar from '../components/customer/CustomerSidebar';
import CustomerFooter from '../components/customer/CustomerFooter';
import Pagination from '../components/customer/Pagination';

const STATUS_STYLES = {
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  pending: 'bg-amber-50 text-amber-700 ring-amber-200',
  processing: 'bg-amber-50 text-amber-700 ring-amber-200',
  failed: 'bg-rose-50 text-rose-700 ring-rose-200',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
  refunded: 'bg-blue-50 text-blue-700 ring-blue-200',
};

const money = (value, currency) => `${currency === 'PKR' ? 'Rs. ' : '$'}${Number(value).toLocaleString()}`;

/**
 * Pure payment ledger — what was charged, when, and its status. No content
 * thumbnails or download actions here; see DownloadHistoryPage for that.
 */
export default function MyOrdersPage() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get('/customer/orders', { params: { page, type: 'payments' } })
      .then((response) => {
        if (cancelled) return;
        setOrders(response.data.data || []);
        setLastPage(response.data.meta?.last_page || 1);
      })
      .catch((error) => console.error('Failed to load orders', error))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [page]);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:pl-[76px]">
      <CustomerSidebar />
      <div className="mx-auto w-full max-w-4xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => navigate('/customer/dashboard')} className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-100">
            <ArrowLeft className="h-4 w-4" /> Marketplace
          </button>
          <h1 className="text-xl font-black text-slate-900">Order History</h1>
        </div>
        <p className="mt-1.5 text-sm text-slate-500">Every payment you've made — for content downloads, see My Downloads.</p>

        {loading ? (
          <div className="mt-6 space-y-3">
            {Array.from({ length: 4 }, (_, index) => <div key={index} className="h-16 animate-pulse rounded-2xl bg-slate-200" />)}
          </div>
        ) : orders.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
            <p className="font-semibold text-slate-700">No orders yet</p>
            <p className="mt-1 text-sm text-slate-500">Payments appear here right after checkout.</p>
          </div>
        ) : (
          <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">Order</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td className="px-4 py-3">
                      <p className="font-mono text-xs font-semibold text-slate-700">{order.merchant_reference}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-400 capitalize" title={order.image?.title}>{order.image?.title}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{order.plan?.name || '—'}</td>
                    <td className="px-4 py-3 text-xs text-slate-500">{new Date(order.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3 text-right font-bold text-slate-800">{money(order.total, order.currency)}</td>
                    <td className="px-4 py-3 text-right">
                      <span className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase ring-1 ring-inset ${STATUS_STYLES[order.payment_status] || STATUS_STYLES.pending}`}>
                        {order.payment_status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <Pagination page={page} lastPage={lastPage} onChange={setPage} />
      </div>

      <CustomerFooter />
    </div>
  );
}
