import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Award, Bookmark, CheckCircle2, Crop, Download, FileCheck2, Film, Image as ImageIcon, ShieldCheck } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LandingHeader from '../components/landing/LandingHeader';
import LandingFooter from '../components/landing/LandingFooter';
import { formatPlanPrice, pickCompactPlans, unitsFor } from '../components/customer/PlanPicker';
import { purchaseAndRedirect } from '../utils/purchase';
import { triggerOrderDownload } from '../utils/directDownload';
import useFreeQuota from '../hooks/useFreeQuota';
import usePlanQuota from '../hooks/usePlanQuota';

const ROLE_REDIRECT = {
  customer: '/customer/dashboard',
  contributor: '/contributor/dashboard',
  admin: '/admin/dashboard',
};

const formatDate = (iso) => (iso ? new Date(iso).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '—');

// Mirrors DownloadFrameService::RATIOS on the backend — display-only here
// (the backend re-validates and does the actual cropping), so a little
// drift wouldn't break anything, but keep these in sync if those change.
const FRAME_OPTIONS = [
  { key: 'original', label: 'Original', ratio: null, use: 'Full image, no cropping' },
  { key: 'square', label: 'Square (1:1)', ratio: [1, 1], use: 'Instagram posts, profile pictures' },
  { key: '4:3', label: '4:3', ratio: [4, 3], use: 'Digital cameras, presentations' },
  { key: '3:4', label: '3:4', ratio: [3, 4], use: 'Portrait photos, posters' },
  { key: '16:9', label: '16:9', ratio: [16, 9], use: 'YouTube videos, TVs, monitors' },
  { key: '9:16', label: '9:16', ratio: [9, 16], use: 'TikTok, Reels, Shorts' },
  { key: '3:2', label: '3:2', ratio: [3, 2], use: 'DSLR cameras, prints' },
  { key: '2:3', label: '2:3', ratio: [2, 3], use: 'Portrait photography' },
];

/** The real pixel dimensions a frame option will produce for this image — the largest centered crop matching that ratio, same math as DownloadFrameService::centeredCrop(). */
function dimsForFrame(image, ratio) {
  if (!image?.width || !image?.height) return null;
  if (!ratio) return `${image.width} × ${image.height} px`;
  const [ratioW, ratioH] = ratio;
  const targetRatio = ratioW / ratioH;
  const sourceRatio = image.width / image.height;
  const [cropW, cropH] = targetRatio > sourceRatio
    ? [image.width, Math.round(image.width / targetRatio)]
    : [Math.round(image.height * targetRatio), image.height];
  return `${cropW} × ${cropH} px`;
}

// Bounding box the live crop preview scales into — a centered CSS
// object-fit: cover on a box of this ratio visually matches
// DownloadFrameService::centeredCrop()'s actual centered crop, so what the
// customer sees here is what they'll get, just not full-res.
const PREVIEW_BOX_PX = 180;

function previewBoxSize(image, ratio) {
  const effectiveRatio = ratio
    ? ratio[0] / ratio[1]
    : (image?.width && image?.height ? image.width / image.height : 4 / 3);
  return effectiveRatio >= 1
    ? { width: PREVIEW_BOX_PX, height: Math.round(PREVIEW_BOX_PX / effectiveRatio) }
    : { width: Math.round(PREVIEW_BOX_PX * effectiveRatio), height: PREVIEW_BOX_PX };
}

/**
 * Photo/video detail page — structural clone of the reference's
 * product.html (image frame + purchase panel + why-choose-us row + similar
 * images + keywords + categories), populated with the REAL clicked upload's
 * data (title, description, contributor credit, dimensions, category,
 * keywords, similar items) via GET /public/photos/{id}. The purchase panel
 * shows the actual admin-configured plans (GET /public/plans) — the
 * cheapest real on_demand pack and the best-per-unit real subscription,
 * same selection logic PlanPicker already uses on the authenticated
 * checkout flow — not fabricated placeholder numbers.
 *
 * "Continue with purchase" creates the order and redirects straight to
 * Stripe (purchaseAndRedirect(), same helper CheckoutPage's "Pay with Card"
 * uses) for an already-signed-in customer — no intermediate checkout-summary
 * page. A guest can't skip auth entirely — buying requires an account — but
 * their chosen plan is remembered (see handlePurchase()) and Login.jsx
 * honors it after they sign in, sending them straight to Stripe too instead
 * of the generic dashboard.
 *
 * If the signed-in customer already has a paid order for this exact upload
 * (GET /customer/images/{id}/order — new endpoint, mirrors Order's own
 * downloadsRemaining() accounting), the purchase panel is replaced with a
 * real Download panel instead: same signed-download-link flow the rest of
 * the app uses (triggerOrderDownload), same per-order re-download limit
 * enforced server-side, so this can't be used to exceed what the on_demand
 * pack they bought actually included. Clicking Download opens an
 * aspect-ratio picker (Square/4:3/3:4/16:9/9:16/3:2/2:3/Original) — a real
 * centered crop generated server-side (DownloadFrameService), not just a
 * CSS preview — only offered once the image is actually paid for.
 *
 * An on_demand pack isn't a re-download cap on ONE image — it's a pool of
 * N image credits usable on ANY image sitewide (exactly like the
 * authenticated CustomerImageDetail.jsx page already works, via
 * useFreeQuota/usePlanQuota — the pool balance lives on the User row,
 * credited by ProcessPaymentEventJob on any finalized plan purchase). So a
 * customer who still has pool capacity left sees a "Download (included in
 * your plan)" button on ANY unpurchased image — claiming it creates a
 * zero-amount plan-pool Order for THAT image server-side, no new Stripe
 * charge — and only falls back to the paid Buy panel once that capacity is
 * actually exhausted.
 *
 * "Try" downloads a free, watermarked preview via GET
 * /public/photos/{id}/try — no account, no order, no quota consumed. Same
 * WatermarkService the authenticated free-trial download already uses
 * (burns a corner mark into a cached copy, master file never touched),
 * wired to a genuinely public endpoint since this button needs to work for
 * every visitor, not just customers who've claimed a free-trial slot.
 */
export default function PhotoDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const justPurchased = searchParams.get('purchased') === '1';
  const { role } = useAuth();
  const dashboardPath = role && ROLE_REDIRECT[role];
  const goToApp = () => navigate(dashboardPath || '/register');

  const [image, setImage] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [plans, setPlans] = useState([]);
  const [currency, setCurrency] = useState('PKR');
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [purchasing, setPurchasing] = useState(false);
  const [purchaseError, setPurchaseError] = useState('');
  const [myOrder, setMyOrder] = useState(null);
  const [ownershipChecked, setOwnershipChecked] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [tryDownloading, setTryDownloading] = useState(false);
  const [frameModalOpen, setFrameModalOpen] = useState(false);
  const [selectedFrame, setSelectedFrame] = useState('original');
  const freeQuota = useFreeQuota();
  const planQuota = usePlanQuota();

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    window.scrollTo({ top: 0 });
    api.get(`/public/photos/${id}`)
      .then((response) => {
        if (cancelled) return;
        setImage(response.data.image);
        setSimilar(response.data.similar || []);
      })
      .catch((error) => {
        if (cancelled) return;
        if (error.response?.status === 404) setNotFound(true);
        console.error('Failed to load photo detail', error);
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [id]);

  useEffect(() => {
    let cancelled = false;
    api.get('/public/plans')
      .then((response) => {
        if (cancelled) return;
        setPlans(response.data.plans || []);
        setCurrency(response.data.currency || 'PKR');
      })
      .catch((error) => console.error('Failed to load plans', error));
    return () => { cancelled = true; };
  }, []);

  // Only a logged-in customer can own anything — check once the real image
  // id is known, so a repeat visit (or landing here post-purchase, or right
  // after claiming a pool credit below) shows the real Download panel
  // instead of asking them to buy it again.
  const checkOwnership = useCallback(async (uploadId) => {
    if (role !== 'customer' || !uploadId) {
      setOwnershipChecked(true);
      return;
    }
    setOwnershipChecked(false);
    try {
      const response = await api.get(`/customer/images/${uploadId}/order`);
      setMyOrder(response.data.order || null);
    } catch (error) {
      console.error('Failed to check ownership', error);
    } finally {
      setOwnershipChecked(true);
    }
  }, [role]);

  useEffect(() => { checkOwnership(image?.id); }, [checkOwnership, image?.id]);

  const handleDownload = async (frame = null) => {
    if (!myOrder || downloading) return;
    setDownloading(true);
    setDownloadError('');
    try {
      await triggerOrderDownload(myOrder.id, frame);
      setFrameModalOpen(false);
      setMyOrder((current) => (current ? {
        ...current,
        download_count: current.download_count + 1,
        downloads_remaining: current.downloads_remaining === null ? null : Math.max(0, current.downloads_remaining - 1),
      } : current));
    } catch (error) {
      setDownloadError(error.response?.data?.message || 'Download failed. Please try again.');
    } finally {
      setDownloading(false);
    }
  };

  /**
   * "Download (included in your plan)" — same free-quota-then-pool-quota
   * order CustomerImageDetail.jsx's handleBuy() uses. Success creates a
   * real (zero-amount) Order server-side and immediately starts the file
   * download; then we re-check ownership so the panel switches to the
   * normal owned/re-download view with the correct remaining count.
   */
  const handleClaimDownload = async () => {
    if (!image || claiming) return;
    setClaiming(true);
    setDownloadError('');
    try {
      const freeResult = await freeQuota.claim(image);
      if (freeResult.success) {
        await triggerOrderDownload(freeResult.order.id);
        await checkOwnership(image.id);
        return;
      }

      const poolResult = await planQuota.claim(image);
      if (poolResult.success) {
        await triggerOrderDownload(poolResult.order.id);
        await checkOwnership(image.id);
        return;
      }

      setDownloadError(
        poolResult.limitReached
          ? 'Your plan is out of downloads for now — buy this one directly below, or upgrade your plan.'
          : 'No downloads remaining. Choose a plan below.'
      );
    } catch (error) {
      setDownloadError(error.response?.data?.message || 'Could not start the download. Please try again.');
    } finally {
      setClaiming(false);
    }
  };

  /** "Try" — free watermarked preview, open to anyone, no auth/order/quota involved. */
  const handleTryDownload = () => {
    if (!image || tryDownloading) return;
    setTryDownloading(true);
    window.location.href = `${api.defaults.baseURL}/public/photos/${image.id}/try`;
    // A large video's first-ever watermark encode can take a while server-side
    // — this is just resetting the button's busy state, not the download
    // itself (the browser's own download UI takes over once the response starts).
    window.setTimeout(() => setTryDownloading(false), 4000);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
        <LandingHeader dashboardPath={dashboardPath} role={role} />
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
          <div className="h-6 w-2/3 animate-pulse rounded bg-slate-200" />
          <div className="mt-6 aspect-[4/3] w-full max-w-3xl animate-pulse rounded bg-slate-200" />
        </div>
        <LandingFooter />
      </div>
    );
  }

  if (notFound || !image) {
    return (
      <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
        <LandingHeader dashboardPath={dashboardPath} role={role} />
        <div className="mx-auto max-w-7xl px-4 py-24 text-center sm:px-6">
          <p className="text-fs-lg font-semibold">This content isn't available.</p>
          <p className="mt-2 text-fs-sm text-slate-500">It may have been removed, or the link is incorrect.</p>
        </div>
        <LandingFooter />
      </div>
    );
  }

  const isVideo = image.content_type === 'video';
  const dimensions = image.width && image.height ? `${image.width} × ${image.height} px` : null;
  const selectedFrameRatio = FRAME_OPTIONS.find((option) => option.key === selectedFrame)?.ratio ?? null;
  const previewSize = previewBoxSize(image, selectedFrameRatio);
  const noun = isVideo ? 'video' : 'image';
  const { onDemand, subscription } = pickCompactPlans(plans, image.content_type);
  const subUnits = subscription ? unitsFor(subscription, image.content_type) : null;
  const effectivePlanId = selectedPlanId || onDemand?.id || subscription?.id || null;

  // Same three-way split as CustomerImageDetail.jsx: a free-trial slot, a
  // plan-pool credit, or (only once both are exhausted) an actual purchase.
  const isFree = role === 'customer' && freeQuota.remainingFor(image.content_type) > 0;
  const isPoolCovered = role === 'customer' && !isFree && planQuota.hasCapacityFor(image.content_type);
  const quotaLoading = role === 'customer' && (freeQuota.loading || planQuota.loading);

  const handlePurchase = async () => {
    if (!effectivePlanId || purchasing) return;

    if (role === 'customer') {
      setPurchasing(true);
      setPurchaseError('');
      try {
        await purchaseAndRedirect({ uploadId: image.id, planId: effectivePlanId, navigate });
      } catch (error) {
        setPurchaseError(error.response?.data?.message || 'Could not start the payment. Please try again.');
        setPurchasing(false);
      }
      return;
    }

    // Not signed in (or signed in as a non-customer role) — remember the
    // chosen plan so Login.jsx can resume straight into Stripe once
    // they've actually got a customer session.
    localStorage.setItem('pending_checkout', JSON.stringify({ imageId: image.id, planId: effectivePlanId }));
    navigate('/register');
  };

  return (
    <div className="min-h-screen bg-slate-50 font-sans text-slate-900">
      <LandingHeader dashboardPath={dashboardPath} role={role} />

      <section className="py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          {justPurchased && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded border border-emerald-200 bg-emerald-50 px-4 py-3">
              <span className="flex items-center gap-2 text-fs-sm font-medium text-emerald-800">
                <CheckCircle2 className="h-5 w-5 shrink-0" /> Payment confirmed — this {isVideo ? 'video' : 'image'} is now unlocked.
              </span>
              <button type="button" onClick={() => navigate('/customer/downloads')} className="text-fs-sm font-semibold text-emerald-700 hover:underline">
                Go to My Downloads →
              </button>
            </div>
          )}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-fs-xs font-medium text-white">
              <Award className="h-3.5 w-3.5" /> Signature: nexora exclusive
            </span>
            <h1 className="text-fs-base font-semibold capitalize">{image.title} stock {isVideo ? 'video' : 'photo'}</h1>
          </div>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_360px]">
            {/* MEDIA + DESCRIPTION */}
            <div>
              <div className="relative overflow-hidden rounded border border-slate-200 bg-white">
                {isVideo && image.video_url ? (
                  <video src={image.video_url} poster={image.image_url} controls className="w-full" />
                ) : (
                  <img src={image.image_url} alt={image.title} className="w-full" />
                )}
                <span className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-0.5 text-fs-xs text-white">{image.id}</span>
              </div>

              <div className="mt-3 flex gap-2">
                <button type="button" onClick={goToApp} className="flex items-center gap-1.5 rounded border border-slate-300 px-3 py-1.5 text-fs-sm hover:border-slate-400"><Crop className="h-4 w-4" /> Crop</button>
                <button type="button" onClick={goToApp} className="flex items-center gap-1.5 rounded border border-slate-300 px-3 py-1.5 text-fs-sm hover:border-slate-400"><Bookmark className="h-4 w-4" /> Save</button>
                <button
                  type="button"
                  onClick={handleTryDownload}
                  disabled={tryDownloading}
                  className="flex items-center gap-1.5 rounded border border-slate-300 px-3 py-1.5 text-fs-sm hover:border-slate-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-4 w-4" /> {tryDownloading ? 'Preparing…' : 'Try'}
                </button>
              </div>

              <h5 className="mt-6 text-fs-md font-semibold">Description</h5>
              <p className="text-fs-base text-slate-500">{image.description || image.title}</p>
            </div>

            {/* PURCHASE / DOWNLOAD PANEL */}
            <div className="h-fit rounded border border-slate-200 bg-white p-5">
              {!ownershipChecked ? (
                <div className="mb-3 h-24 animate-pulse rounded bg-slate-100" />
              ) : myOrder ? (
                /* Already owned — real download, real per-order limit (Order::downloadsRemaining()) enforced server-side, same as everywhere else in the app. */
                <>
                  <div className="mb-3 rounded border border-emerald-200 bg-emerald-50 p-3">
                    <p className="text-fs-sm font-semibold text-emerald-800">✓ You own this {noun}</p>
                    <p className="mt-0.5 text-fs-xs text-emerald-700">Purchased via {myOrder.plan?.name || 'your plan'} · {myOrder.plan?.license || 'Standard'} license</p>
                  </div>

                  <p className="mb-3 text-fs-xs text-slate-500">
                    {myOrder.downloads_remaining === null
                      ? 'Unlimited re-downloads'
                      : `${myOrder.downloads_remaining} of ${myOrder.plan?.download_limit ?? myOrder.downloads_remaining} re-download${myOrder.downloads_remaining === 1 ? '' : 's'} left`}
                  </p>

                  {downloadError && <p className="mb-3 text-fs-xs text-rose-600">{downloadError}</p>}

                  <button
                    type="button"
                    onClick={() => (isVideo ? handleDownload() : setFrameModalOpen(true))}
                    disabled={downloading || myOrder.downloads_remaining === 0}
                    className="mb-2 flex w-full items-center justify-center gap-2 rounded bg-emerald-600 py-2.5 text-fs-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download className="h-4 w-4" /> {downloading ? 'Preparing download…' : myOrder.downloads_remaining === 0 ? 'Download limit reached' : `Download this ${noun}`}
                  </button>
                  {myOrder.downloads_remaining === 0 && (
                    <button type="button" onClick={goToApp} className="w-full rounded border border-slate-300 py-2.5 text-fs-sm hover:border-slate-400">Upgrade for more downloads</button>
                  )}
                </>
              ) : quotaLoading ? (
                <div className="mb-3 h-24 animate-pulse rounded bg-slate-100" />
              ) : isFree || isPoolCovered ? (
                /* Not bought yet, but a free-trial slot or plan-pool credit covers it — any image sitewide, not just the one they originally paid for. Claiming spends that credit and unlocks THIS image specifically. */
                <>
                  <div className="mb-3 rounded border border-sky-200 bg-sky-50 p-3">
                    <p className="text-fs-sm font-semibold text-sky-800">{isFree ? 'Free download available' : 'Included in your plan'}</p>
                    <p className="mt-0.5 text-fs-xs text-sky-700">
                      {isFree
                        ? 'New-customer free trial — no charge.'
                        : `${planQuota.remainingFor(image.content_type) === null ? 'Unlimited' : planQuota.remainingFor(image.content_type)} ${noun} download${planQuota.remainingFor(image.content_type) === 1 ? '' : 's'} left in your plan.`}
                    </p>
                  </div>

                  {downloadError && <p className="mb-3 text-fs-xs text-rose-600">{downloadError}</p>}

                  <button
                    type="button"
                    onClick={handleClaimDownload}
                    disabled={claiming}
                    className="mb-2 flex w-full items-center justify-center gap-2 rounded bg-sky-600 py-2.5 text-fs-sm font-medium text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Download className="h-4 w-4" /> {claiming ? 'Preparing download…' : `Download this ${noun}`}
                  </button>
                </>
              ) : (
                <>
                  {onDemand && (
                    <label className="mb-3 flex items-start gap-2">
                      <input
                        type="radio"
                        name="priceOption"
                        checked={effectivePlanId === onDemand.id}
                        onChange={() => setSelectedPlanId(onDemand.id)}
                        className="mt-1 accent-slate-900"
                      />
                      <span className="text-fs-sm">
                        <span className="font-semibold">{formatPlanPrice(onDemand.price, currency)}</span> for this {noun} — {onDemand.name}<br />
                        <span className="text-fs-xs text-slate-500">
                          {unitsFor(onDemand, image.content_type) == null ? `Unlimited ${noun}s` : `${unitsFor(onDemand, image.content_type)} ${noun}${unitsFor(onDemand, image.content_type) === 1 ? '' : 's'}`} · no commitment
                        </span>
                      </span>
                    </label>
                  )}

                  {subscription && (
                    <div className="mb-3 rounded border border-rose-200 bg-rose-50 p-3">
                      <span className="mb-2 inline-block rounded bg-rose-600 px-2 py-0.5 text-fs-xs font-semibold text-white">Best value subscription</span>
                      <label className="flex items-start gap-2">
                        <input
                          type="radio"
                          name="priceOption"
                          checked={effectivePlanId === subscription.id}
                          onChange={() => setSelectedPlanId(subscription.id)}
                          className="mt-1 accent-rose-600"
                        />
                        <span className="text-fs-sm">
                          <strong>{subUnits ? formatPlanPrice(subscription.price / subUnits, currency) : formatPlanPrice(subscription.price, currency)}</strong> for this {noun}<br />
                          <span className="text-fs-xs">
                            {subUnits == null ? `Unlimited ${noun}s` : `${subUnits} ${noun}s`} for {formatPlanPrice(subscription.price, currency)} — {subscription.name}
                          </span>
                        </span>
                      </label>
                      <ul className="mt-2 space-y-1 text-fs-xs text-slate-600">
                        <li>✓ {subscription.license} license included</li>
                        <li>✓ Powerful {noun} customization tools</li>
                        <li>✓ Real, AI-verified contributor content</li>
                      </ul>
                    </div>
                  )}

                  {!onDemand && !subscription && (
                    <p className="mb-3 text-fs-sm text-slate-400">No plans are available right now — please check back later.</p>
                  )}

                  {purchaseError && <p className="mb-3 text-fs-xs text-rose-600">{purchaseError}</p>}

                  <button
                    type="button"
                    onClick={handlePurchase}
                    disabled={!effectivePlanId || purchasing}
                    className="mb-2 w-full rounded bg-slate-900 py-2.5 text-fs-sm font-medium text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {purchasing ? 'Redirecting to payment…' : 'Continue with purchase'}
                  </button>
                  <button type="button" onClick={() => navigate('/pricing')} className="w-full rounded border border-slate-300 py-2.5 text-fs-sm hover:border-slate-400">View plans and pricing</button>
                </>
              )}

              <h6 className="mb-3 mt-5 text-center text-fs-sm font-semibold">Why choose nexora?</h6>
              <div className="grid grid-cols-3 gap-2 text-center text-fs-xs">
                <div>
                  <div className="mx-auto mb-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100"><ImageIcon className="h-4 w-4" /></div>
                  Exclusive content
                </div>
                <div>
                  <div className="mx-auto mb-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100"><ShieldCheck className="h-4 w-4" /></div>
                  AI-Free Library
                </div>
                <div>
                  <div className="mx-auto mb-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100"><FileCheck2 className="h-4 w-4" /></div>
                  Simple Licensing
                </div>
              </div>

              <hr className="my-4 border-slate-200" />
              <p className="mb-1 text-fs-xs">Includes our <button type="button" onClick={goToApp} className="text-rose-600 hover:underline">standard license</button>.</p>
              <p className="text-fs-xs">Add an <button type="button" onClick={goToApp} className="text-rose-600 hover:underline">extended license</button>.</p>

              {image.contributor?.id ? (
                <button
                  type="button"
                  onClick={() => navigate(`/contributors/${image.contributor.id}`)}
                  className="mt-3 flex items-center gap-2 text-left"
                >
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 text-fs-xs font-semibold text-slate-600">
                    {image.contributor?.name?.charAt(0) || '?'}
                  </span>
                  <span className="text-fs-xs">Credit: <strong className="hover:underline">{image.contributor?.name || 'nexora contributor'}</strong></span>
                  {image.contributor?.contributor_level && (
                    <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-fs-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                      <Award className="h-3 w-3" /> {image.contributor.contributor_level}
                    </span>
                  )}
                </button>
              ) : (
                <div className="mt-3 flex items-center gap-2">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-slate-200 text-fs-xs font-semibold text-slate-600">
                    {image.contributor?.name?.charAt(0) || '?'}
                  </span>
                  <span className="text-fs-xs">Credit: <strong>{image.contributor?.name || 'nexora contributor'}</strong></span>
                  {image.contributor?.contributor_level && (
                    <span className="flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-fs-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                      <Award className="h-3 w-3" /> {image.contributor.contributor_level}
                    </span>
                  )}
                </div>
              )}

              <p className="mt-3 text-fs-xs text-slate-500">
                {dimensions && <>Largest size: {dimensions}<br /></>}
                Stock {isVideo ? 'video' : 'photo'} ID: {image.id}<br />
                Published: {formatDate(image.published_at)}<br />
                Categories: <button type="button" onClick={goToApp} className="text-rose-600 hover:underline">{image.category}</button>
              </p>
            </div>
          </div>

          {/* SIMILAR IMAGES */}
          <div className="mb-3 mt-10 flex items-center justify-between">
            <h5 className="text-fs-md font-semibold">Similar {isVideo ? 'videos' : 'images'}</h5>
            <button type="button" onClick={() => navigate(`/search?type=${image.content_type}`)} className="text-fs-sm text-rose-600 hover:underline">
              View all {isVideo ? 'videos' : 'photos'} ›
            </button>
          </div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {similar.map((item) => (
              <button key={item.id} type="button" onClick={() => navigate(`/photo/${item.id}`)} className="group aspect-[4/3] overflow-hidden rounded bg-slate-100">
                {item.image_url ? (
                  <img src={item.image_url} alt={item.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-slate-300">
                    {item.content_type === 'video' ? <Film className="h-6 w-6" /> : <ImageIcon className="h-6 w-6" />}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* KEYWORDS */}
          {image.keywords?.length > 0 && (
            <>
              <h5 className="mb-2 mt-8 text-fs-md font-semibold">Keywords</h5>
              <div className="mb-6 flex flex-wrap gap-2">
                {image.keywords.map((keyword) => (
                  <button
                    key={keyword}
                    type="button"
                    onClick={() => navigate(`/search?q=${encodeURIComponent(keyword)}`)}
                    className="rounded-full border border-slate-200 px-3 py-1 text-fs-xs hover:border-slate-400"
                  >
                    {keyword}
                  </button>
                ))}
              </div>
            </>
          )}

          {/* CATEGORIES */}
          <h5 className="mb-2 text-fs-md font-semibold">Categories</h5>
          <div className="flex flex-wrap gap-2">
            {[image.category, image.sub_category].filter(Boolean).map((category) => (
              <button key={category} type="button" onClick={goToApp} className="rounded-full border border-slate-200 px-3 py-1 text-fs-xs hover:border-slate-400">
                {category}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* ASPECT-RATIO PICKER — a centered crop to a standard ratio, only ever shown for an already-paid order (see myOrder branch above) */}
      {frameModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 animate-fadeIn" role="dialog" aria-modal="true" onClick={() => !downloading && setFrameModalOpen(false)}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-2xl animate-scaleIn" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-fs-md font-semibold">Choose an aspect ratio to download</h3>
            <p className="mt-0.5 text-fs-xs text-slate-500">Pick the frame that fits where you're using it.</p>

            {!isVideo && image.image_url && (
              <div className="mt-4 flex flex-col items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 py-3">
                <div
                  className="overflow-hidden rounded shadow-sm ring-1 ring-black/5 transition-[width,height] duration-200"
                  style={{ width: previewSize.width, height: previewSize.height }}
                >
                  <img src={image.image_url} alt="Crop preview" className="h-full w-full object-cover" />
                </div>
                <span className="text-fs-xs text-slate-400">Preview</span>
              </div>
            )}

            <div className="mt-4 max-h-80 space-y-2 overflow-y-auto">
              {FRAME_OPTIONS.map((option) => (
                <label
                  key={option.key}
                  className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2.5 ${selectedFrame === option.key ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 hover:border-slate-300'}`}
                >
                  <span className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="downloadFrame"
                      checked={selectedFrame === option.key}
                      onChange={() => setSelectedFrame(option.key)}
                      className="accent-emerald-600"
                    />
                    <span>
                      <span className="block text-fs-sm font-medium">{option.label}</span>
                      <span className="block text-fs-xs text-slate-400">{option.use}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-fs-xs text-slate-500">{dimsForFrame(image, option.ratio) || ''}</span>
                </label>
              ))}
            </div>

            {downloadError && <p className="mt-3 text-fs-xs text-rose-600">{downloadError}</p>}

            <button
              type="button"
              onClick={() => handleDownload(selectedFrame)}
              disabled={downloading}
              className="mt-4 flex w-full items-center justify-center gap-2 rounded bg-emerald-600 py-2.5 text-fs-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Download className="h-4 w-4" /> {downloading ? 'Preparing download…' : 'Download'}
            </button>
          </div>
        </div>
      )}

      <LandingFooter />
    </div>
  );
}
