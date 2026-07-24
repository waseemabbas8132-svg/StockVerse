import api from '../services/api';
import { refetchPlanQuota } from '../hooks/usePlanQuota';

/**
 * Fetches the signed download link for an already-claimed order and sends
 * the browser straight to it — the response is Content-Disposition:
 * attachment, so this starts a file download without leaving the page.
 *
 * `frame` (optional) is the aspect-ratio picker — 'square' | '4:3' | '3:4' |
 * '16:9' | '9:16' | '3:2' | '2:3' | 'original' (see
 * DownloadFrameService::ratios() backend-side) — a centered crop to that
 * ratio. Only meaningful for a genuinely paid order; the backend ignores
 * it for free-trial/watermarked downloads.
 *
 * A re-download consumes a plan-pool credit ON THE SERVER when the file is
 * actually served, which happens after this function returns — so the pool
 * is re-fetched shortly after to flip buttons everywhere the moment the
 * last credit is spent.
 */
export async function triggerOrderDownload(orderId, frame = null) {
  const { data } = await api.post(`/customer/orders/${orderId}/download-link`, frame ? { frame } : {});
  window.location.href = data.download_url;
  window.setTimeout(() => { refetchPlanQuota(); }, 2500);
}
