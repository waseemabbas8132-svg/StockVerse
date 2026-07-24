import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowUpCircle, Download, Gift, Loader2 } from 'lucide-react';
import api from '../services/api';
import useFreeQuota from '../hooks/useFreeQuota';

/**
 * Landing screen right after claiming a free download (see useFreeQuota.claim()).
 * Deliberately distinct from OrderStatusPage — no payment happened here, so
 * it shouldn't look or talk like a checkout receipt (no "Payment Successful",
 * no "Total: Rs. 0"). Buy Now purchases still land on OrderStatusPage as before.
 */
export default function FreeDownloadPage() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const freeQuota = useFreeQuota();

  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [limitReached, setLimitReached] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.get(`/customer/orders/${orderId}`)
      .then((response) => { if (!cancelled) setOrder(response.data.order); })
      .catch((error) => console.error('Failed to load order', error))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [orderId]);

  const handleDownload = async () => {
    setDownloading(true);
    setDownloadError('');
    try {
      const response = await api.post(`/customer/orders/${orderId}/download-link`);
      window.location.href = response.data.download_url;
    } catch (error) {
      const message = error.response?.data?.message || 'Download failed.';
      setDownloadError(message);
      if (error.response?.status === 403 && /limit/i.test(message)) setLimitReached(true);
    } finally {
      setDownloading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Loader2 className="h-8 w-8 animate-spin text-slate-400" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="rounded-3xl bg-white p-10 text-center shadow-sm ring-1 ring-slate-100">
          <p className="text-lg font-semibold text-slate-800">Download not found</p>
          <button type="button" onClick={() => navigate('/customer/dashboard')} className="mt-4 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700">
            Back to marketplace
          </button>
        </div>
      </div>
    );
  }

  const outOfDownloads = limitReached || (order.downloads_remaining !== null && order.downloads_remaining <= 0);

  const remainingText = [
    freeQuota.images_remaining > 0 && `${freeQuota.images_remaining} image${freeQuota.images_remaining === 1 ? '' : 's'}`,
    freeQuota.videos_remaining > 0 && `${freeQuota.videos_remaining} video${freeQuota.videos_remaining === 1 ? '' : 's'}`,
  ].filter(Boolean).join(' and ');

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <div className="w-full max-w-lg overflow-hidden rounded-3xl bg-white shadow-sm ring-2 ring-emerald-100">
        {order.image?.image_url && (
          <img src={order.image.image_url} alt={order.image.title} className="h-48 w-full object-cover" />
        )}

        <div className="p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 ring-1 ring-inset ring-emerald-200">
            <Gift className="h-6 w-6 text-emerald-600" />
          </div>
          <h1 className="mt-4 text-2xl font-black text-slate-900">
            {outOfDownloads ? "You've Already Downloaded This" : 'Your Free Download is Ready!'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-500">
            {outOfDownloads ? (
              <>
                <span className="font-semibold capitalize text-slate-700">{order.image?.title}</span> was already downloaded with your one-time free credit for this item. To download it again, upgrade to a paid plan.
              </>
            ) : (
              <>
                <span className="font-semibold capitalize text-slate-700">{order.image?.title}</span> is unlocked at no cost — part of your welcome trial, no purchase needed.
              </>
            )}
          </p>

          {downloadError && (
            <p className="mt-4 rounded-xl bg-rose-50 px-4 py-3 text-xs font-medium text-rose-600">{downloadError}</p>
          )}

          {outOfDownloads ? (
            <button
              type="button"
              onClick={() => navigate(`/customer/plans/${order.image?.id}`)}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-amber-500 px-5 py-3 text-sm font-bold text-white transition hover:bg-amber-600"
            >
              <ArrowUpCircle className="h-4 w-4" />
              Upgrade
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDownload}
              disabled={downloading}
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:opacity-50"
            >
              {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              {downloading ? 'Preparing download…' : 'Download Now'}
            </button>
          )}

          {remainingText && (
            <p className="mt-4 text-xs text-slate-400">
              🎁 {outOfDownloads
                ? `Want something else for free? You still have ${remainingText} available on other images/videos.`
                : `You still have ${remainingText} free — no card needed.`}
            </p>
          )}

          <div className="mt-6 flex justify-center gap-3">
            <button type="button" onClick={() => navigate('/customer/orders')} className="rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700">
              My Orders
            </button>
            <button type="button" onClick={() => navigate('/customer/dashboard')} className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100">
              Keep Browsing
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
