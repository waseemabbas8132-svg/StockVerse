import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, Download, Heart, ShieldCheck, Zap } from 'lucide-react';
import api from '../services/api';
import MarketplaceCard from '../components/customer/MarketplaceCard';
import CustomerSidebar from '../components/customer/CustomerSidebar';
import CustomerFooter from '../components/customer/CustomerFooter';
import PlanLimitModal from '../components/customer/PlanLimitModal';
import PlanPicker, { pickCompactPlans } from '../components/customer/PlanPicker';
import Toast from '../components/Toast';
import useFavorites from '../hooks/useFavorites';
import useFreeQuota from '../hooks/useFreeQuota';
import usePlanQuota from '../hooks/usePlanQuota';
import { triggerOrderDownload } from '../utils/directDownload';

export default function CustomerImageDetail() {
  const { imageId } = useParams();
  const navigate = useNavigate();
  const { isFavorite, toggleFavorite } = useFavorites();
  const freeQuota = useFreeQuota();
  const planQuota = usePlanQuota();
  const [limitModalImage, setLimitModalImage] = useState(null);

  const [image, setImage] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });

  const [plans, setPlans] = useState([]);
  const [currency, setCurrency] = useState('PKR');
  const [selectedPlanId, setSelectedPlanId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    window.scrollTo(0, 0);

    api.get(`/customer/images/${imageId}`)
      .then((response) => {
        if (cancelled) return;
        setImage(response.data.image);
        setSimilar(response.data.similar || []);
      })
      .catch((error) => {
        console.error('Failed to load image', error);
        if (!cancelled) setToast({ visible: true, type: 'error', message: 'Image not found or no longer available.' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [imageId]);

  // The plan picker (on-demand + subscription options) is shown inline right
  // here, Shutterstock-style, instead of sending the customer to a separate
  // page — only needed once we know they don't already have free/pool access.
  // The subscription option is pre-selected, matching Shutterstock's default.
  useEffect(() => {
    let cancelled = false;
    api.get('/plans')
      .then((response) => {
        if (cancelled) return;
        const loadedPlans = response.data.plans || [];
        setPlans(loadedPlans);
        setCurrency(response.data.currency || 'PKR');
        const { onDemand, subscription } = pickCompactPlans(loadedPlans, 'image');
        setSelectedPlanId((current) => current ?? subscription?.id ?? onDemand?.id ?? null);
      })
      .catch((error) => console.error('Failed to load plans', error));
    return () => { cancelled = true; };
  }, []);

  const handleBuy = async () => {
    const freeResult = await freeQuota.claim(image);
    if (freeResult.success) {
      setToast({ visible: true, type: 'success', message: 'Download starting…' });
      await triggerOrderDownload(freeResult.order.id);
      return;
    }

    const poolResult = await planQuota.claim(image);
    if (poolResult.success) {
      setToast({ visible: true, type: 'success', message: 'Download starting…' });
      await triggerOrderDownload(poolResult.order.id);
      return;
    }
    if (poolResult.limitReached) {
      setLimitModalImage(image);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 md:pl-[calc(76px+1rem)]">
        <CustomerSidebar />
        <div className="mx-auto max-w-6xl animate-pulse">
          <div className="h-8 w-40 rounded-full bg-slate-200" />
          <div className="mt-6 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
            <div className="h-[480px] rounded-3xl bg-slate-200" />
            <div className="space-y-4">
              <div className="h-8 w-3/4 rounded bg-slate-200" />
              <div className="h-24 rounded-2xl bg-slate-200" />
              <div className="h-40 rounded-2xl bg-slate-200" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!image) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 md:pl-[76px]">
        <CustomerSidebar />
        <div className="rounded-3xl bg-white p-10 text-center shadow-sm ring-1 ring-slate-100">
          <p className="text-lg font-semibold text-slate-800">Image not available</p>
          <button
            type="button"
            onClick={() => navigate('/customer/dashboard')}
            className="mt-4 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
          >
            Back to marketplace
          </button>
        </div>
        <Toast type={toast.type} message={toast.message} visible={toast.visible} onClose={() => setToast((c) => ({ ...c, visible: false }))} />
      </div>
    );
  }

  const favorite = isFavorite(image.id);
  const isFree = freeQuota.remainingFor(image.content_type) > 0;
  const isPoolCovered = !isFree && planQuota.hasCapacityFor(image.content_type);
  const needsPurchase = !isFree && !isPoolCovered;
  const buyLabel = isFree ? 'Free Download' : 'Download';
  const buyTone = isFree
    ? 'bg-emerald-500 shadow-emerald-500/25 hover:bg-emerald-600'
    : 'bg-blue-600 shadow-blue-600/25 hover:bg-blue-700';
  const contentType = image.content_type === 'video' ? 'video' : 'image';

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:pl-[76px]">
      <CustomerSidebar />
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <button
          type="button"
          onClick={() => navigate('/customer/dashboard')}
          className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to marketplace
        </button>

        <div className="mt-6 grid gap-8 lg:grid-cols-[1.4fr_1fr]">
          {/* Preview — dark canvas so the artwork pops, like a real gallery viewer */}
          <div className="flex items-center justify-center overflow-hidden rounded-3xl bg-slate-950 shadow-lg ring-1 ring-slate-900/10">
            {image.content_type === 'video' ? (
              <video
                src={image.video_url}
                poster={image.image_url || undefined}
                controls
                muted
                playsInline
                preload="metadata"
                className="max-h-[560px] w-full bg-slate-950"
              />
            ) : (
              <img src={image.image_url} alt={image.title} className="max-h-[560px] w-full object-contain" />
            )}
          </div>

          {/* Details */}
          <div className="space-y-5">
            <div>
              <h1 className="text-2xl font-black capitalize leading-tight tracking-tight text-slate-900">{image.title}</h1>
              {image.description && <p className="mt-2 text-sm leading-relaxed text-slate-600">{image.description}</p>}
            </div>

            {/* Purchase card */}
            <div className="overflow-hidden rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-lg font-black text-slate-900">Download this content</span>
                <div className="flex items-center gap-2">
                  {isFree && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-700 ring-1 ring-inset ring-emerald-200">
                      Included free
                    </span>
                  )}
                  {isPoolCovered && (
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-blue-700 ring-1 ring-inset ring-blue-200">
                      Included in your plan
                    </span>
                  )}
                  {!needsPurchase && (
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                      {image.license} License
                    </span>
                  )}
                </div>
              </div>

              {needsPurchase ? (
                <>
                  <div className="mt-5">
                    <PlanPicker
                      plans={plans}
                      contentType={contentType}
                      currency={currency}
                      selectedPlanId={selectedPlanId}
                      onSelect={setSelectedPlanId}
                    />
                  </div>
                  <div className="mt-5 flex gap-3">
                    <button
                      type="button"
                      disabled={!selectedPlanId}
                      onClick={() => navigate(`/customer/checkout/${image.id}/${selectedPlanId}`)}
                      className="flex h-12 flex-1 items-center justify-center rounded-lg bg-[#fc3441] px-5 text-[15px] font-bold text-white transition hover:bg-[#e02534] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Download
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(image.id)}
                      aria-pressed={favorite}
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg ring-1 transition ${
                        favorite ? 'bg-rose-50 ring-rose-200' : 'bg-white ring-slate-200 hover:bg-slate-50'
                      }`}
                      aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'}
                    >
                      <Heart className={`h-5 w-5 ${favorite ? 'fill-rose-500 text-rose-500' : 'text-slate-500'}`} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/customer/plans/${image.id}`)}
                    className="mt-4 w-full text-center text-[15px] font-bold text-slate-900 transition hover:underline"
                  >
                    See all pricing plans
                  </button>
                </>
              ) : (
                <div className="mt-4 flex gap-3">
                  <button
                    type="button"
                    onClick={handleBuy}
                    className={`flex flex-1 items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-bold text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 ${buyTone}`}
                  >
                    <Download className="h-4 w-4" />
                    {buyLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleFavorite(image.id)}
                    aria-pressed={favorite}
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ring-1 transition hover:-translate-y-0.5 ${
                      favorite ? 'bg-rose-50 ring-rose-200' : 'bg-white ring-slate-200 hover:bg-slate-50'
                    }`}
                    aria-label={favorite ? 'Remove from favorites' : 'Add to favorites'}
                  >
                    <Heart className={`h-5 w-5 ${favorite ? 'fill-rose-500 text-rose-500' : 'text-slate-500'}`} />
                  </button>
                </div>
              )}

              <div className="mt-4 flex items-center gap-4 border-t border-slate-100 pt-4 text-xs font-medium text-slate-500">
                <span className="flex items-center gap-1.5">
                  <Zap className="h-3.5 w-3.5 text-amber-500" /> Instant download
                </span>
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" /> Licensed & secure
                </span>
              </div>
            </div>

            {/* Contributor + review status */}
            <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => image.contributor?.id && navigate(`/customer/contributors/${image.contributor.id}`)}
                  className="min-w-0 text-left transition hover:opacity-70"
                  disabled={!image.contributor?.id}
                >
                  <p className="text-xs uppercase tracking-wide text-slate-400">Contributor</p>
                  <p className="mt-1 truncate text-sm font-semibold text-slate-800 hover:underline">{image.contributor?.name}</p>
                  {image.contributor_member_since && (
                    <p className="text-xs text-slate-400">Member since {image.contributor_member_since}</p>
                  )}
                </button>
                <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-200">
                  <BadgeCheck className="h-4 w-4" />
                  AI Approved{image.overall_score != null ? ` · ${image.overall_score}` : ''}
                </span>
              </div>
            </div>

            {/* Meta */}
            <div className="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-400">Category</dt>
                  <dd className="mt-0.5 font-medium text-slate-800">{image.category}</dd>
                </div>
                {image.sub_category && (
                  <div>
                    <dt className="text-xs uppercase tracking-wide text-slate-400">Subcategory</dt>
                    <dd className="mt-0.5 font-medium text-slate-800">{image.sub_category}</dd>
                  </div>
                )}
              </dl>
              {image.keywords?.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-xs uppercase tracking-wide text-slate-400">Keywords</p>
                  <div className="flex flex-wrap gap-1.5">
                    {image.keywords.map((keyword) => (
                      <span key={keyword} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs text-slate-600 transition hover:bg-slate-200">
                        {keyword}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Similar images */}
        {similar.length > 0 && (
          <section className="mt-12">
            <h2 className="mb-4 text-lg font-black tracking-tight text-slate-900">Similar Images</h2>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
              {similar.map((item) => (
                <MarketplaceCard
                  key={item.id}
                  image={item}
                  isFavorite={isFavorite(item.id)}
                  onToggleFavorite={toggleFavorite}
                  onOpen={(target) => navigate(`/customer/images/${target.id}`)}
                  onSimilar={(target) => navigate(`/customer/images/${target.id}`)}
                  onBuy={async (target) => {
                    const freeResult = await freeQuota.claim(target);
                    if (freeResult.success) {
                      setToast({ visible: true, type: 'success', message: 'Download starting…' });
                      await triggerOrderDownload(freeResult.order.id);
                      return;
                    }
                    const poolResult = await planQuota.claim(target);
                    if (poolResult.success) {
                      setToast({ visible: true, type: 'success', message: 'Download starting…' });
                      await triggerOrderDownload(poolResult.order.id);
                      return;
                    }
                    if (poolResult.limitReached) {
                      setLimitModalImage(target);
                      return;
                    }
                    navigate(`/customer/plans/${target.id}`);
                  }}
                  onContributorClick={(contributorId) => navigate(`/customer/contributors/${contributorId}`)}
                  isFreeEligible={freeQuota.remainingFor(item.content_type) > 0}
                  isPoolEligible={planQuota.hasCapacityFor(item.content_type)}
                  hasPlan={planQuota.hasPlan}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      <CustomerFooter />

      <Toast type={toast.type} message={toast.message} visible={toast.visible} onClose={() => setToast((c) => ({ ...c, visible: false }))} />

      <PlanLimitModal open={!!limitModalImage} image={limitModalImage} onClose={() => setLimitModalImage(null)} />
    </div>
  );
}
