import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Heart } from 'lucide-react';
import api from '../services/api';
import CustomerSidebar from '../components/customer/CustomerSidebar';
import CustomerFooter from '../components/customer/CustomerFooter';
import CustomerNavbar from '../components/customer/CustomerNavbar';
import CustomerProfileDrawer from '../components/customer/CustomerProfileDrawer';
import Pagination from '../components/customer/Pagination';
import PlanLimitModal from '../components/customer/PlanLimitModal';
import MarketplaceCard, { MarketplaceCardSkeleton } from '../components/customer/MarketplaceCard';
import Toast from '../components/Toast';
import useFavorites from '../hooks/useFavorites';
import useFreeQuota from '../hooks/useFreeQuota';
import usePlanQuota from '../hooks/usePlanQuota';
import { triggerOrderDownload } from '../utils/directDownload';

export default function CustomerFavorites() {
  const navigate = useNavigate();
  const { favorites, isFavorite, toggleFavorite } = useFavorites();
  const freeQuota = useFreeQuota();
  const planQuota = usePlanQuota();
  const [profileOpen, setProfileOpen] = useState(false);
  const [limitModalImage, setLimitModalImage] = useState(null);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });

  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);

  // A favorite added/removed changes the underlying id list — start back on page 1.
  useEffect(() => { setPage(1); }, [favorites.length]);

  useEffect(() => {
    let cancelled = false;
    if (favorites.length === 0) {
      setImages([]);
      setLastPage(1);
      setLoading(false);
      return undefined;
    }
    setLoading(true);
    api.get('/customer/images', { params: { ids: favorites.join(','), page } })
      .then((response) => {
        if (cancelled) return;
        setImages(response.data.data || []);
        setLastPage(response.data.meta?.last_page || 1);
      })
      .catch((error) => console.error('Failed to load favorites', error))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [favorites, page]);

  const openImage = (image) => navigate(`/customer/images/${image.id}`);
  const handleBuy = async (image) => {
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
      return;
    }

    navigate(`/customer/plans/${image.id}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:pl-[76px]">
      <CustomerSidebar />

      <CustomerNavbar onOpenProfile={() => setProfileOpen(true)} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <div className="mb-6 flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-rose-50 text-rose-500">
            <Heart className="h-4 w-4 fill-rose-500" />
          </span>
          <h1 className="text-2xl font-black tracking-tight text-slate-900">Your Favorites</h1>
        </div>

        {loading ? (
          <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {Array.from({ length: 8 }, (_, index) => <MarketplaceCardSkeleton key={index} />)}
          </div>
        ) : images.length === 0 ? (
          <div className="mx-auto max-w-md rounded-3xl border border-dashed border-slate-200 bg-white p-12 text-center">
            <Heart className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-lg font-semibold text-slate-700">No favorites yet</p>
            <p className="mt-2 text-sm text-slate-500">Tap the heart on any image or video to save it here for later.</p>
            <button
              type="button"
              onClick={() => navigate('/customer/dashboard')}
              className="mt-5 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700"
            >
              Browse the marketplace
            </button>
          </div>
        ) : (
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
        )}

        <Pagination page={page} lastPage={lastPage} onChange={setPage} />
      </main>

      <CustomerFooter />

      <CustomerProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} />

      <PlanLimitModal open={!!limitModalImage} image={limitModalImage} onClose={() => setLimitModalImage(null)} />

      <Toast type={toast.type} message={toast.message} visible={toast.visible} onClose={() => setToast((c) => ({ ...c, visible: false }))} />
    </div>
  );
}
