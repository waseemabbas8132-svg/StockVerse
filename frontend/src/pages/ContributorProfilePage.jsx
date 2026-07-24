import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Award, ChevronLeft, ChevronRight, Film, FolderOpen, Gem, Image as ImageIcon, MapPin, PenTool, Search, Shapes, Share2, Star, User as UserIcon } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LandingHeader from '../components/landing/LandingHeader';
import LandingFooter from '../components/landing/LandingFooter';
import Toast from '../components/Toast';

const ROLE_REDIRECT = {
  customer: '/customer/dashboard',
  contributor: '/contributor/dashboard',
  admin: '/admin/dashboard',
};

const PER_PAGE = 24;

// Tab key -> the `type` query param PublicMarketplaceController::contributorUploads() understands.
const TAB_TO_TYPE = { images: 'image', videos: 'video', illustrations: 'illustration', vectors: 'vector' };

function yearsSince(dateString) {
  const years = (Date.now() - new Date(dateString).getTime()) / (1000 * 60 * 60 * 24 * 365.25);
  return Math.max(1, Math.floor(years));
}

/**
 * Guest-facing contributor profile (/contributors/:id) — reached by
 * clicking a contributor's credit on the Photo Detail page. Structural
 * clone of a real stock-site contributor gallery: avatar + name + share,
 * image/video counts, location/tagline/badges, an Images/Videos/
 * Collections/About tab bar, a search box scoping the current tab's
 * grid, and a "Top images by X" grid with sort + pagination — all
 * populated from GET /public/contributors/{id} (+ /uploads), the guest
 * mirror of CustomerContributorController.
 *
 * "Collections" has no public-facing backing yet in nexora (collections
 * are a private, contributor-only organizing feature — see
 * CollectionController) — the tab is shown for structural parity with the
 * reference, but honestly reports 0 / an empty state rather than
 * fabricating a count, same principle as the guest search page honestly
 * showing 0 results for content types the catalog doesn't have.
 */
export default function ContributorProfilePage() {
  const { contributorId } = useParams();
  const navigate = useNavigate();
  const { role } = useAuth();
  const dashboardPath = role && ROLE_REDIRECT[role];

  const [contributor, setContributor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [tab, setTab] = useState('images');
  const [items, setItems] = useState([]);
  const [itemsLoading, setItemsLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    window.scrollTo({ top: 0 });

    api.get(`/public/contributors/${contributorId}`)
      .then((response) => { if (!cancelled) setContributor(response.data.contributor); })
      .catch((error) => { if (!cancelled && error.response?.status === 404) setNotFound(true); })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [contributorId]);

  // Switching tabs (or a fresh contributor) always resets back to page 1.
  useEffect(() => { setPage(1); }, [tab, contributorId]);

  useEffect(() => {
    if (tab === 'about' || tab === 'collections') return undefined;
    let cancelled = false;
    setItemsLoading(true);

    api.get(`/public/contributors/${contributorId}/uploads`, {
      params: { type: TAB_TO_TYPE[tab] || 'image', page, per_page: PER_PAGE },
    })
      .then((response) => {
        if (cancelled) return;
        setItems(response.data.data || []);
        setTotal(response.data.meta?.total ?? 0);
        setLastPage(response.data.meta?.last_page ?? 1);
      })
      .catch((error) => console.error('Failed to load contributor uploads', error))
      .finally(() => { if (!cancelled) setItemsLoading(false); });

    return () => { cancelled = true; };
  }, [contributorId, tab, page]);

  const filteredItems = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return items;
    return items.filter((item) => item.title?.toLowerCase().includes(trimmed));
  }, [items, query]);

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title: contributor?.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setToast({ visible: true, type: 'success', message: 'Profile link copied to clipboard.' });
    } catch {
      // Share sheet dismissed / clipboard denied — not an error worth surfacing.
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-white font-sans text-slate-900">
        <LandingHeader dashboardPath={dashboardPath} role={role} />
        <div className="mx-auto max-w-7xl animate-pulse px-4 py-10 sm:px-6">
          <div className="flex items-center gap-5">
            <div className="h-20 w-20 rounded-full bg-slate-200" />
            <div className="space-y-2">
              <div className="h-6 w-48 rounded bg-slate-200" />
              <div className="h-4 w-32 rounded bg-slate-100" />
            </div>
          </div>
        </div>
        <LandingFooter />
      </div>
    );
  }

  if (notFound || !contributor) {
    return (
      <div className="min-h-screen bg-white font-sans text-slate-900">
        <LandingHeader dashboardPath={dashboardPath} role={role} />
        <div className="mx-auto max-w-7xl px-4 py-24 text-center sm:px-6">
          <p className="text-fs-lg font-semibold">This contributor isn't available.</p>
          <p className="mt-2 text-fs-sm text-slate-500">The profile may have been removed, or the link is incorrect.</p>
        </div>
        <LandingFooter />
      </div>
    );
  }

  const totalAssets = contributor.images_count + contributor.videos_count
    + (contributor.illustrations_count || 0) + (contributor.vectors_count || 0);
  const TABS = [
    { key: 'images', label: 'Images', icon: ImageIcon, count: contributor.images_count },
    { key: 'videos', label: 'Videos', icon: Film, count: contributor.videos_count },
    { key: 'illustrations', label: 'Illustrations', icon: Shapes, count: contributor.illustrations_count || 0 },
    { key: 'vectors', label: 'Vectors', icon: PenTool, count: contributor.vectors_count || 0 },
    { key: 'collections', label: 'Collections', icon: FolderOpen, count: 0 },
    { key: 'about', label: 'About', icon: UserIcon, count: null },
  ];

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900">
      <LandingHeader dashboardPath={dashboardPath} role={role} />

      <div className="mx-auto max-w-7xl px-4 pt-8 sm:px-6">
        {/* PROFILE HEADER */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-slate-200 text-2xl font-bold text-slate-500">
            {contributor.avatar_url ? (
              <img src={contributor.avatar_url} alt={contributor.name} className="h-full w-full object-cover" />
            ) : (
              contributor.name?.charAt(0).toUpperCase()
            )}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-fs-xl font-bold text-slate-900">{contributor.name}</h1>
              <button
                type="button"
                onClick={handleShare}
                className="flex items-center gap-1.5 rounded-full border border-slate-300 px-3 py-1 text-fs-xs font-medium text-slate-700 transition hover:border-slate-400"
              >
                <Share2 className="h-3.5 w-3.5" /> Share
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-8 gap-y-1">
              <span>
                <span className="block text-fs-base font-bold text-slate-900">{contributor.images_count}</span>
                <span className="block text-fs-xs text-slate-400">Images</span>
              </span>
              <span>
                <span className="block text-fs-base font-bold text-slate-900">{contributor.videos_count}</span>
                <span className="block text-fs-xs text-slate-400">Videos</span>
              </span>
              <span>
                <span className="block text-fs-base font-bold text-slate-900">{contributor.illustrations_count || 0}</span>
                <span className="block text-fs-xs text-slate-400">Illustrations</span>
              </span>
              <span>
                <span className="block text-fs-base font-bold text-slate-900">{contributor.vectors_count || 0}</span>
                <span className="block text-fs-xs text-slate-400">Vectors</span>
              </span>
            </div>

            {contributor.location && (
              <p className="mt-2 flex items-center gap-1 text-fs-xs text-slate-500">
                <MapPin className="h-3.5 w-3.5" /> {contributor.location}
              </p>
            )}

            {contributor.tagline && (
              <p className="mt-2 max-w-xl text-fs-sm text-slate-600">{contributor.tagline}</p>
            )}

            <div className="mt-3 flex flex-wrap gap-2">
              {contributor.contributor_level && (
                <span className="flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-fs-xs font-semibold text-amber-700 ring-1 ring-inset ring-amber-200">
                  <Award className="h-3.5 w-3.5" /> {contributor.contributor_level}
                </span>
              )}
              <span className="flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-fs-xs font-semibold text-sky-700 ring-1 ring-inset ring-sky-200">
                <Star className="h-3.5 w-3.5" /> {yearsSince(contributor.member_since)} Year{yearsSince(contributor.member_since) === 1 ? '' : 's'}
              </span>
              <span className="flex items-center gap-1 rounded-full bg-violet-50 px-3 py-1 text-fs-xs font-semibold text-violet-700 ring-1 ring-inset ring-violet-200">
                <Gem className="h-3.5 w-3.5" /> {totalAssets} Assets
              </span>
            </div>
          </div>
        </div>

        {/* TABS */}
        <div className="mt-6 flex gap-1 border-b border-slate-200">
          {TABS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-fs-sm font-semibold transition ${
                tab === item.key ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <item.icon className="h-4 w-4" />
              {item.label}
              {item.count !== null && ` (${item.count})`}
            </button>
          ))}
        </div>

        {/* SEARCH */}
        {tab !== 'about' && (
          <div className="flex justify-center py-6">
            <div className="flex w-full max-w-md items-center rounded-full border border-slate-300 px-4 py-2">
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={`Search this contributor`}
                className="w-full bg-transparent text-fs-sm outline-none placeholder:text-slate-400"
              />
              <Search className="h-4 w-4 shrink-0 text-slate-400" />
            </div>
          </div>
        )}

        {/* TAB CONTENT */}
        {tab === 'about' ? (
          <div className="max-w-2xl pb-16">
            <dl className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <dt className="text-fs-xs uppercase tracking-wide text-slate-400">Member since</dt>
                <dd className="mt-1 font-medium text-slate-800">{contributor.member_since}</dd>
              </div>
              {contributor.location && (
                <div>
                  <dt className="text-fs-xs uppercase tracking-wide text-slate-400">Location</dt>
                  <dd className="mt-1 font-medium text-slate-800">{contributor.location}</dd>
                </div>
              )}
              {contributor.contributor_type && (
                <div>
                  <dt className="text-fs-xs uppercase tracking-wide text-slate-400">Contributor type</dt>
                  <dd className="mt-1 font-medium text-slate-800">{contributor.contributor_type}</dd>
                </div>
              )}
              {contributor.level_of_expertise && (
                <div>
                  <dt className="text-fs-xs uppercase tracking-wide text-slate-400">Level of expertise</dt>
                  <dd className="mt-1 font-medium text-slate-800">{contributor.level_of_expertise}</dd>
                </div>
              )}
            </dl>
            {contributor.biography && (
              <p className="mt-6 text-fs-sm leading-relaxed text-slate-600">{contributor.biography}</p>
            )}
          </div>
        ) : tab === 'collections' ? (
          <div className="rounded-2xl border border-dashed border-slate-200 py-16 text-center">
            <p className="text-fs-sm font-semibold text-slate-700">No public collections yet.</p>
            <p className="mt-1 text-fs-xs text-slate-500">{contributor.name} hasn't made any collections public.</p>
          </div>
        ) : (
          <div className="pb-16">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-fs-md font-semibold">Top {tab} by {contributor.name}</h2>
                <p className="text-fs-xs text-slate-500">
                  {total} stock {tab === 'videos' ? 'videos' : 'photos, vectors, and illustrations'} from {contributor.name}.
                </p>
              </div>

              <div className="flex items-center gap-4">
                <span className="flex items-center gap-2 text-fs-xs text-slate-500">
                  Sort by
                  <span className="rounded border border-slate-200 px-2.5 py-1.5 font-medium text-slate-700">Top {tab}</span>
                </span>
                {lastPage > 1 && (
                  <div className="flex items-center gap-1.5 text-fs-xs text-slate-500">
                    <button
                      type="button"
                      onClick={() => setPage((current) => Math.max(1, current - 1))}
                      disabled={page <= 1}
                      className="rounded border border-slate-200 p-1 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Previous page"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <span className="rounded border border-slate-200 px-2 py-0.5 font-semibold text-slate-800">{page}</span>
                    <button
                      type="button"
                      onClick={() => setPage((current) => Math.min(lastPage, current + 1))}
                      disabled={page >= lastPage}
                      className="rounded border border-slate-200 p-1 disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label="Next page"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <span>of {lastPage}</span>
                  </div>
                )}
              </div>
            </div>

            {itemsLoading ? (
              <div className="mt-5 columns-2 gap-0.5 sm:columns-3 md:columns-4 lg:columns-6">
                {Array.from({ length: 12 }, (_, index) => (
                  <div key={index} className="mb-0.5 aspect-[4/3] break-inside-avoid animate-pulse bg-slate-100" />
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <p className="py-16 text-center text-fs-sm text-slate-400">No {tab} published yet.</p>
            ) : (
              <div className="mt-5 columns-2 gap-0.5 sm:columns-3 md:columns-4 lg:columns-6">
                {filteredItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(`/photo/${item.id}`)}
                    className="group relative mb-0.5 block w-full break-inside-avoid overflow-hidden bg-slate-100"
                  >
                    {(item.thumbnail_url || item.image_url) ? (
                      <img src={item.thumbnail_url || item.image_url} alt={item.title} loading="lazy" className="h-auto w-full transition duration-300 group-hover:scale-105" />
                    ) : (
                      <span className="flex aspect-[4/3] w-full items-center justify-center text-slate-300">
                        {item.content_type === 'video' ? <Film className="h-6 w-6" /> : <ImageIcon className="h-6 w-6" />}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      <LandingFooter />

      <Toast
        type={toast.type}
        message={toast.message}
        visible={toast.visible}
        onClose={() => setToast((current) => ({ ...current, visible: false }))}
      />
    </div>
  );
}
