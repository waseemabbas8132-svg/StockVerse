import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Award, Film, Image as ImageIcon, MapPin, PenTool, Shapes, User as UserIcon } from 'lucide-react';
import api from '../services/api';
import MarketplaceCard, { MarketplaceCardSkeleton } from '../components/customer/MarketplaceCard';
import CustomerSidebar from '../components/customer/CustomerSidebar';
import CustomerFooter from '../components/customer/CustomerFooter';
import Pagination from '../components/customer/Pagination';
import PlanLimitModal from '../components/customer/PlanLimitModal';
import Toast from '../components/Toast';
import useFavorites from '../hooks/useFavorites';
import useFreeQuota from '../hooks/useFreeQuota';
import usePlanQuota from '../hooks/usePlanQuota';
import { triggerOrderDownload } from '../utils/directDownload';

const TABS = [
  { key: 'images', label: 'Images', icon: ImageIcon, countKey: 'images_count' },
  { key: 'videos', label: 'Videos', icon: Film, countKey: 'videos_count' },
  { key: 'illustrations', label: 'Illustrations', icon: Shapes, countKey: 'illustrations_count' },
  { key: 'vectors', label: 'Vectors', icon: PenTool, countKey: 'vectors_count' },
  { key: 'about', label: 'About', icon: UserIcon },
];

// Tab key -> the `type` query param CustomerContributorController::uploads() understands.
const TAB_TO_TYPE = { images: 'image', videos: 'video', illustrations: 'illustration', vectors: 'vector' };

function yearsSince(dateString) {
  const years = (Date.now() - new Date(dateString).getTime()) / (1000 * 60 * 60 * 24 * 365.25);
  return Math.max(1, Math.floor(years));
}

export default function CustomerContributorProfile() {
  const { contributorId } = useParams();
  const navigate = useNavigate();
  const { isFavorite, toggleFavorite } = useFavorites();
  const freeQuota = useFreeQuota();
  const planQuota = usePlanQuota();
  const [limitModalImage, setLimitModalImage] = useState(null);

  const [contributor, setContributor] = useState(null);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [tab, setTab] = useState('images');
  const [notFound, setNotFound] = useState(false);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);

  // Switching Images/Videos is a different result set — back to page 1.
  useEffect(() => { setPage(1); }, [tab]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    window.scrollTo(0, 0);

    api.get(`/customer/contributors/${contributorId}`)
      .then((response) => { if (!cancelled) setContributor(response.data.contributor); })
      .catch(() => { if (!cancelled) setNotFound(true); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [contributorId]);

  useEffect(() => {
    if (tab === 'about') return;
    let cancelled = false;
    setItemsLoading(true);

    api.get(`/customer/contributors/${contributorId}/uploads`, { params: { type: TAB_TO_TYPE[tab] || 'image', page } })
      .then((response) => {
        if (cancelled) return;
        setItems(response.data.data || []);
        setLastPage(response.data.meta?.last_page || 1);
      })
      .catch((error) => {
        console.error('Failed to load contributor uploads', error);
        if (!cancelled) setToast({ visible: true, type: 'error', message: 'Failed to load content.' });
      })
      .finally(() => { if (!cancelled) setItemsLoading(false); });

    return () => { cancelled = true; };
  }, [contributorId, tab, page]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 md:pl-[calc(76px+1rem)]">
        <CustomerSidebar />
        <div className="mx-auto max-w-6xl animate-pulse">
          <div className="h-8 w-40 rounded-full bg-slate-200" />
          <div className="mt-6 h-40 rounded-3xl bg-slate-200" />
        </div>
      </div>
    );
  }

  if (notFound || !contributor) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 md:pl-[76px]">
        <CustomerSidebar />
        <div className="rounded-3xl bg-white p-10 text-center shadow-sm ring-1 ring-slate-100">
          <p className="text-lg font-semibold text-slate-800">Contributor not found</p>
          <button
            type="button"
            onClick={() => navigate('/customer/dashboard')}
            className="mt-4 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
          >
            Back to marketplace
          </button>
        </div>
      </div>
    );
  }

  const totalAssets = contributor.images_count + contributor.videos_count
    + (contributor.illustrations_count || 0) + (contributor.vectors_count || 0);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 md:pl-[76px]">
      <CustomerSidebar />
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-100"
        >
          <ArrowLeft className="h-4 w-4" />
          Back
        </button>

        {/* Profile header */}
        <div className="mt-6 flex flex-col gap-5 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-slate-100 sm:flex-row sm:items-center">
          <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full bg-slate-200 text-3xl font-bold text-slate-500">
            {contributor.name?.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-black text-slate-900">{contributor.name}</h1>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-slate-500">
              <span><strong className="text-slate-900">{contributor.images_count}</strong> Images</span>
              <span><strong className="text-slate-900">{contributor.videos_count}</strong> Videos</span>
              <span><strong className="text-slate-900">{contributor.illustrations_count || 0}</strong> Illustrations</span>
              <span><strong className="text-slate-900">{contributor.vectors_count || 0}</strong> Vectors</span>
              {contributor.location && (
                <span className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {contributor.location}</span>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {contributor.contributor_level && (
                <span className="flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                  <Award className="h-3.5 w-3.5" /> {contributor.contributor_level}
                </span>
              )}
              <span className="flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
                <Award className="h-3.5 w-3.5" /> {yearsSince(contributor.member_since)} Year{yearsSince(contributor.member_since) === 1 ? '' : 's'}
              </span>
              <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700 ring-1 ring-inset ring-violet-200">
                {totalAssets}+ Assets
              </span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="mt-6 flex gap-1 border-b border-slate-200">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                tab === item.key ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
              {item.countKey && ` (${contributor[item.countKey] || 0})`}
            </button>
          ))}
        </div>

        {/* Tab content */}
        {tab === 'about' ? (
          <div className="mt-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-xs uppercase tracking-wide text-slate-400">Member since</dt>
                <dd className="mt-1 font-medium text-slate-800">{contributor.member_since}</dd>
              </div>
              {contributor.location && (
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-400">Location</dt>
                  <dd className="mt-1 font-medium text-slate-800">{contributor.location}</dd>
                </div>
              )}
              {contributor.level_of_expertise && (
                <div>
                  <dt className="text-xs uppercase tracking-wide text-slate-400">Level of expertise</dt>
                  <dd className="mt-1 font-medium text-slate-800">{contributor.level_of_expertise}</dd>
                </div>
              )}
            </dl>
          </div>
        ) : itemsLoading ? (
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, index) => <MarketplaceCardSkeleton key={index} />)}
          </div>
        ) : items.length === 0 ? (
          <p className="mt-16 text-center text-sm text-slate-400">No {tab} published yet.</p>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
            {items.map((item) => (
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
        )}

        {tab !== 'about' && <Pagination page={page} lastPage={lastPage} onChange={setPage} />}
      </div>

      <CustomerFooter />

      <Toast type={toast.type} message={toast.message} visible={toast.visible} onClose={() => setToast((c) => ({ ...c, visible: false }))} />

      <PlanLimitModal open={!!limitModalImage} image={limitModalImage} onClose={() => setLimitModalImage(null)} />
    </div>
  );
}
