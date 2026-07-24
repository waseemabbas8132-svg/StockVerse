import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowUpCircle, Download, Loader2 } from 'lucide-react';
import api from '../services/api';
import CustomerSidebar from '../components/customer/CustomerSidebar';
import CustomerFooter from '../components/customer/CustomerFooter';
import Pagination from '../components/customer/Pagination';
import Toast from '../components/Toast';

/**
 * Content-focused history — every image/video you've unlocked (paid, free,
 * or plan-pool) with a re-download action. Payment/billing details live on
 * the separate Order History page instead.
 */
export default function DownloadHistoryPage() {
  const navigate = useNavigate();
  const [downloads, setDownloads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloadingId, setDownloadingId] = useState(null);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get('/customer/orders', { params: { page, type: 'downloads' } })
      .then((response) => {
        if (cancelled) return;
        setDownloads(response.data.data || []);
        setLastPage(response.data.meta?.last_page || 1);
      })
      .catch((error) => console.error('Failed to load downloads', error))
      .finally(() => !cancelled && setLoading(false));
    return () => { cancelled = true; };
  }, [page]);

  const handleDownload = async (order) => {
    setDownloadingId(order.id);
    try {
      const response = await api.post(`/customer/orders/${order.id}/download-link`);
      window.location.href = response.data.download_url;
      setToast({ visible: true, type: 'success', message: 'Download started — link valid for a few minutes only.' });
      setDownloads((current) => current.map((entry) => (
        entry.id === order.id
          ? { ...entry, download_count: entry.download_count + 1, downloads_remaining: entry.downloads_remaining === null ? null : Math.max(0, entry.downloads_remaining - 1) }
          : entry
      )));
    } catch (error) {
      const message = error.response?.data?.message || 'Download failed.';
      setToast({ visible: true, type: 'error', message });
      if (error.response?.status === 403 && /limit/i.test(message)) {
        setDownloads((current) => current.map((entry) => (entry.id === order.id ? { ...entry, downloads_remaining: 0 } : entry)));
      }
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:pl-[76px]">
      <CustomerSidebar />
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
        <div className="flex items-center justify-between">
          <button type="button" onClick={() => navigate('/customer/dashboard')} className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 hover:bg-slate-100">
            <ArrowLeft className="h-4 w-4" /> Marketplace
          </button>
          <h1 className="text-xl font-black text-slate-900">My Downloads</h1>
        </div>
        <p className="mt-1.5 text-sm text-slate-500">Every image and video you've unlocked — for billing/payment history, see Order History.</p>

        {loading ? (
          <div className="mt-6 space-y-4">
            {Array.from({ length: 3 }, (_, index) => <div key={index} className="h-28 animate-pulse rounded-2xl bg-slate-200" />)}
          </div>
        ) : downloads.length === 0 ? (
          <div className="mt-10 rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
            <p className="font-semibold text-slate-700">No downloads yet</p>
            <p className="mt-1 text-sm text-slate-500">Content you unlock (free, plan, or purchase) appears here.</p>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {downloads.map((order) => (
              <div key={order.id} className="flex flex-wrap items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
                <img src={order.image?.image_url} alt={order.image?.title} className="h-20 w-28 rounded-xl object-cover" loading="lazy" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold capitalize text-slate-900">{order.image?.title}</p>
                  <p className="text-xs text-slate-500">
                    {order.plan?.name} plan · {order.plan?.license} license · {new Date(order.created_at).toLocaleDateString()}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {order.downloads_remaining === null ? 'Unlimited re-downloads' : `${order.downloads_remaining} re-download${order.downloads_remaining === 1 ? '' : 's'} left`}
                  </p>
                </div>
                {order.downloads_remaining !== null && order.downloads_remaining <= 0 ? (
                  <button
                    type="button"
                    onClick={() => navigate(`/customer/plans/${order.image?.id}`)}
                    className="flex items-center gap-2 rounded-full bg-amber-500 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-amber-600"
                  >
                    <ArrowUpCircle className="h-4 w-4" />
                    Upgrade
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleDownload(order)}
                    disabled={downloadingId === order.id}
                    className="flex items-center gap-2 rounded-full bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {downloadingId === order.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    Download
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        <Pagination page={page} lastPage={lastPage} onChange={setPage} />
      </div>

      <CustomerFooter />

      <Toast type={toast.type} message={toast.message} visible={toast.visible} onClose={() => setToast((c) => ({ ...c, visible: false }))} />
    </div>
  );
}
