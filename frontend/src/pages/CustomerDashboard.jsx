import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Gift, Sparkles } from 'lucide-react';
import api from '../services/api';
import MarketplaceCard, { MarketplaceCardSkeleton } from '../components/customer/MarketplaceCard';
import CustomerSidebar from '../components/customer/CustomerSidebar';
import CustomerFooter from '../components/customer/CustomerFooter';
import CustomerNavbar from '../components/customer/CustomerNavbar';
import CustomerProfileDrawer from '../components/customer/CustomerProfileDrawer';
import Pagination from '../components/customer/Pagination';
import PlanLimitModal from '../components/customer/PlanLimitModal';
import Toast from '../components/Toast';
import useFavorites from '../hooks/useFavorites';
import useFreeQuota from '../hooks/useFreeQuota';
import usePlanQuota from '../hooks/usePlanQuota';
import { triggerOrderDownload } from '../utils/directDownload';
import { CATEGORIES } from '../data/categoryTaxonomy';

const POLL_INTERVAL_MS = 10000;

export default function CustomerDashboard() {
  const navigate = useNavigate();
  const location = useLocation();
  const { isFavorite, toggleFavorite } = useFavorites();
  const freeQuota = useFreeQuota();
  const planQuota = usePlanQuota();
  const [profileOpen, setProfileOpen] = useState(false);
  const [limitModalImage, setLimitModalImage] = useState(null);

  const [images, setImages] = useState([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [contentType, setContentType] = useState(''); // '' | 'image' | 'video'
  const [category, setCategory] = useState('');
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });

  // Landing here fresh off a successful Stripe payment (see OrderStatusPage)
  // — greet with a toast and refresh the plan quota so Download buttons and
  // badges reflect the newly credited pool immediately.
  useEffect(() => {
    if (!location.state?.paymentSuccess) return;
    setToast({ visible: true, type: 'success', message: 'Payment successful — your plan is active. Happy downloading!' });
    planQuota.refetch();
    navigate(location.pathname, { replace: true, state: {} });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state?.paymentSuccess]);

  const params = useMemo(() => ({
    ...(query ? { q: query } : {}),
    ...(contentType ? { type: contentType } : {}),
    ...(category ? { category } : {}),
  }), [query, contentType, category]);

  const fetchPage = useCallback(async (pageNumber) => {
    const response = await api.get('/customer/images', { params: { ...params, page: pageNumber } });
    const { data, meta } = response.data;
    setLastPage(meta?.last_page ?? 1);
    setPage(pageNumber);
    setImages(data);
  }, [params]);

  // Initial load + reload on search/category change — always starts back on page 1.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchPage(1)
      .catch((error) => {
        console.error('Failed to load marketplace', error);
        if (!cancelled) setToast({ visible: true, type: 'error', message: 'Failed to load images. Please retry.' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [fetchPage]);

  const goToPage = (pageNumber) => {
    fetchPage(pageNumber).catch((error) => {
      console.error('Failed to load page', error);
      setToast({ visible: true, type: 'error', message: 'Failed to load that page. Please retry.' });
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Auto refresh: newly published images surface without a manual reload —
  // only while browsing page 1, since that's where new content would land.
  useEffect(() => {
    const interval = window.setInterval(async () => {
      if (page !== 1) return;
      try {
        const response = await api.get('/customer/images', { params: { ...params, page: 1 } });
        const fresh = response.data.data || [];
        setImages((current) => {
          const existingIds = new Set(current.map((image) => image.id));
          const brandNew = fresh.filter((image) => !existingIds.has(image.id));
          if (brandNew.length === 0) return current;
          setToast({ visible: true, type: 'success', message: `${brandNew.length} new image${brandNew.length > 1 ? 's' : ''} just published.` });
          return [...brandNew, ...current];
        });
      } catch {
        // transient network issue — retry next tick
      }
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(interval);
  }, [params, page]);

  const openImage = (image) => navigate(`/customer/images/${image.id}`);
  const handleBuy = async (image) => {
    const freeResult = await freeQuota.claim(image);
    if (freeResult.success) {
      setToast({ visible: true, type: 'success', message: 'Download starting…' });
      await triggerOrderDownload(freeResult.order.id);
      return;
    }

    // Repeat downloads reuse the existing order — the server counts every
    // one against the plan pool, and the post-download refetch flips the
    // buttons everywhere the moment the last credit is spent.
    const poolResult = await planQuota.claim(image);
    if (poolResult.success) {
      setToast({ visible: true, type: 'success', message: 'Download starting…' });
      await triggerOrderDownload(poolResult.order.id);
      return;
    }
    if (poolResult.limitReached) {
      setLimitModalImage(image);
      return;
    }

    navigate(`/customer/plans/${image.id}`);
  };

  const isBrowsingDefault = !query && !contentType && !category;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:pl-[76px]">
      <CustomerSidebar />
      <CustomerNavbar
        search={{
          value: searchInput,
          onChange: (event) => setSearchInput(event.target.value),
          onSubmit: (event) => {
            event.preventDefault();
            setQuery(searchInput.trim());
          },
        }}
        categories={{
          list: CATEGORIES,
          activeType: contentType,
          activeCategory: category,
          onSelectAll: () => { setContentType(''); setCategory(''); },
          onSelectType: (type, cat) => { setContentType(type); setCategory(cat || ''); },
        }}
        onOpenProfile={() => setProfileOpen(true)}
      />

      {/* Hero strip — only on the default, unfiltered browse view */}
      {isBrowsingDefault && (
        <div className="relative overflow-hidden border-b border-slate-200/70 bg-gradient-to-br from-slate-900 via-slate-900 to-rose-950">
          <div
            className="absolute inset-0 opacity-40"
            style={{ backgroundImage: 'radial-gradient(circle at 15% 20%, rgba(244,63,94,0.35), transparent 45%), radial-gradient(circle at 85% 75%, rgba(245,158,11,0.25), transparent 45%)' }}
          />
          <div className="relative mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.2em] text-rose-300">
              <Sparkles className="h-3.5 w-3.5" /> Premium visual content
            </p>
            <h1 className="mt-2 max-w-xl text-2xl font-black leading-tight tracking-tight text-white sm:text-3xl">
              Every image and video, priced by the people who made it.
            </h1>
            <p className="mt-2 max-w-lg text-sm text-slate-300">
              Browse thousands of contributor-owned photos and clips. Buy once, download instantly — no subscriptions locked away in fine print.
            </p>
          </div>
        </div>
      )}

      {/* Grid */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {!freeQuota.loading && (freeQuota.images_remaining > 0 || freeQuota.videos_remaining > 0) && (
          <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-2xl bg-gradient-to-r from-rose-50 via-orange-50 to-amber-50 px-4 py-3.5 text-sm font-medium text-rose-900 shadow-sm ring-1 ring-inset ring-rose-100">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/70 text-rose-600 shadow-sm">
              <Gift className="h-4 w-4" />
            </span>
            <span>
              <span className="font-bold">Free downloads available:</span>{' '}
              {freeQuota.images_remaining > 0 && `${freeQuota.images_remaining} image${freeQuota.images_remaining === 1 ? '' : 's'}`}
              {freeQuota.images_remaining > 0 && freeQuota.videos_remaining > 0 && ' and '}
              {freeQuota.videos_remaining > 0 && `${freeQuota.videos_remaining} video${freeQuota.videos_remaining === 1 ? '' : 's'}`}
              {' '}— no purchase needed, just hit Buy Now on any item.
            </span>
          </div>
        )}
        {loading ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {Array.from({ length: 10 }, (_, index) => <MarketplaceCardSkeleton key={index} />)}
          </div>
        ) : images.length === 0 ? (
          <div className="mx-auto max-w-md rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
            <p className="text-lg font-semibold text-slate-700">No images found</p>
            <p className="mt-2 text-sm text-slate-500">
              {query || category !== 'All'
                ? 'Try a different search or category.'
                : 'New content is published automatically as contributors pass AI review.'}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
              {images.map((image) => (
                <MarketplaceCard
                  key={image.id}
                  image={image}
                  isFavorite={isFavorite(image.id)}
                  onToggleFavorite={toggleFavorite}
                  onOpen={openImage}
                  onSimilar={openImage}
                  onBuy={handleBuy}
                  onContributorClick={(contributorId) => navigate(`/customer/contributors/${contributorId}`)}
                  isFreeEligible={freeQuota.remainingFor(image.content_type) > 0}
                  isPoolEligible={planQuota.hasCapacityFor(image.content_type)}
                  hasPlan={planQuota.hasPlan}
                />
              ))}
            </div>

            <Pagination page={page} lastPage={lastPage} onChange={goToPage} />
          </>
        )}
      </main>

      <CustomerFooter />

      <Toast
        type={toast.type}
        message={toast.message}
        visible={toast.visible}
        onClose={() => setToast((current) => ({ ...current, visible: false }))}
      />

      <CustomerProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} />

      <PlanLimitModal open={!!limitModalImage} image={limitModalImage} onClose={() => setLimitModalImage(null)} />
    </div>
  );
}
