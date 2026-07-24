import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Film, Image as ImageIcon } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LandingHeader from '../components/landing/LandingHeader';
import LandingFooter from '../components/landing/LandingFooter';

const ROLE_REDIRECT = {
  customer: '/customer/dashboard',
  contributor: '/contributor/dashboard',
  admin: '/admin/dashboard',
};

const SKELETON_CARDS = Array.from({ length: 12 }, (_, index) => index);
const EMPTY_META = { current_page: 1, last_page: 1, total: 0 };

// image/video are real catalog content; illustration/vector are shown on
// the landing page's Find Visuals tiles but nexora doesn't have that
// content yet — same page/structure, honestly 0 results instead of either
// silently listing photos under the wrong label or hiding the tile.
const TYPE_LABELS = { video: 'video', image: 'photo', illustration: 'illustration', vector: 'vector' };
const UNAVAILABLE_TYPES = ['illustration', 'vector'];

/** width/height on the upload → a horizontal/vertical/square label shown under each result. */
function orientationOf(item) {
  if (!item.width || !item.height) return null;
  if (item.width === item.height) return 'square';
  return item.width > item.height ? 'horizontal' : 'vertical';
}

/**
 * Search results page — result-count header + masonry results grid, wired
 * to real published contributor content via GET /public/search (q + type,
 * paginated). The filter sidebar (orientation/people/color/license/price)
 * and sort dropdown were removed — none of that had real data behind it
 * (this marketplace doesn't track per-image color/people tags or a flat
 * per-item price), so it was UI that looked like it filtered but didn't.
 * Pagination at the bottom is a nexora addition.
 */
export default function SearchResultsPage() {
  const navigate = useNavigate();
  const { role } = useAuth();
  const dashboardPath = role && ROLE_REDIRECT[role];
  const [searchParams] = useSearchParams();
  const query = searchParams.get('q') || '';
  const typeParam = searchParams.get('type');
  const categoryParam = searchParams.get('category') || '';
  const subCategoryParam = searchParams.get('sub_category') || '';

  const [page, setPage] = useState(1);
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(EMPTY_META);
  const [loading, setLoading] = useState(true);

  const goToApp = () => navigate(dashboardPath || '/register');

  useEffect(() => { setPage(1); }, [query, typeParam, categoryParam, subCategoryParam]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get('/public/search', {
      params: {
        page,
        ...(query ? { q: query } : {}),
        ...(typeParam ? { type: typeParam } : {}),
        ...(categoryParam ? { category: categoryParam } : {}),
        ...(subCategoryParam ? { sub_category: subCategoryParam } : {}),
      },
    })
      .then((response) => {
        if (cancelled) return;
        setItems(response.data.data || []);
        setMeta(response.data.meta || EMPTY_META);
      })
      .catch((error) => console.error('Failed to load search results', error))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [page, query, typeParam, categoryParam, subCategoryParam]);

  const typeLabel = TYPE_LABELS[typeParam] || 'result';
  const categoryLabel = subCategoryParam ? `${categoryParam} › ${subCategoryParam}` : categoryParam;
  const heading = query
    ? `${meta.total} result${meta.total === 1 ? '' : 's'} for "${query}"${categoryLabel ? ` in ${categoryLabel}` : ''}`
    : categoryLabel
      ? `${meta.total} ${categoryLabel} ${typeLabel}${meta.total === 1 ? '' : 's'}`
      : `${meta.total} ${typeLabel}${meta.total === 1 ? '' : 's'}`;
  const isUnavailableType = UNAVAILABLE_TYPES.includes(typeParam) && !query;

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900">
      <LandingHeader dashboardPath={dashboardPath} role={role} />

      <section className="py-8">
        <div className="mx-auto max-w-[1600px] px-4 sm:px-6">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h1 className="text-xl font-semibold">{loading ? '— results' : heading}</h1>
          </div>

          {/* RESULTS GRID — real published contributor content from GET /public/search.
              Masonry (CSS multi-column), not a fixed-aspect grid — every image
              keeps its natural aspect ratio (no crop), same as Shutterstock's
              own gallery. Column width stays constant; card height varies. */}
          <div>
            {loading ? (
                <div className="columns-2 gap-4 md:columns-3 xl:columns-4">
                  {SKELETON_CARDS.map((index) => (
                    <div key={index} className="mb-4 break-inside-avoid">
                      <div className="aspect-[4/3] w-full animate-pulse rounded bg-slate-100" />
                      <div className="mt-2 h-3.5 w-4/5 animate-pulse rounded bg-slate-100" />
                      <div className="mt-1.5 h-3 w-1/3 animate-pulse rounded bg-slate-100" />
                    </div>
                  ))}
                </div>
              ) : items.length === 0 ? (
                <p className="py-20 text-center text-fs-sm text-slate-400">
                  {isUnavailableType
                    ? `${typeLabel.charAt(0).toUpperCase() + typeLabel.slice(1)}s aren't part of the nexora catalog yet — check back soon.`
                    : 'No results found. Try a different search.'}
                </p>
              ) : (
                <div className="columns-2 gap-4 md:columns-3 xl:columns-4">
                  {items.map((item) => {
                    const orientation = orientationOf(item);
                    return (
                      <button key={item.id} type="button" onClick={() => navigate(`/photo/${item.id}`)} className="group mb-4 block w-full break-inside-avoid text-left">
                        <div className="relative w-full overflow-hidden rounded bg-slate-100">
                          {(item.thumbnail_url || item.image_url) ? (
                            <img src={item.thumbnail_url || item.image_url} alt={item.title} loading="lazy" className="h-auto w-full transition duration-300 group-hover:scale-105" />
                          ) : (
                            <span className="flex aspect-[4/3] w-full items-center justify-center text-slate-300">
                              {item.content_type === 'video' ? <Film className="h-8 w-8" /> : <ImageIcon className="h-8 w-8" />}
                            </span>
                          )}
                          {item.content_type === 'video' && (
                            <span className="absolute left-2 top-2 rounded bg-black/70 px-1.5 py-0.5 text-fs-xs font-semibold text-white">
                              <Film className="mr-1 inline h-3 w-3" />Video
                            </span>
                          )}
                        </div>
                        <p className="mt-2 truncate text-fs-sm font-medium capitalize text-slate-800">{item.title}</p>
                        <p className="text-fs-xs text-slate-500">
                          {item.category}{item.sub_category ? ` › ${item.sub_category}` : ''}{orientation ? ` · ${orientation}` : ''}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* PAGINATION — nexora addition, not present in the reference */}
              {meta.last_page > 1 && (
                <div className="mt-8 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    className="flex items-center gap-1 rounded border border-slate-300 px-3 py-1.5 text-fs-sm text-slate-700 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" /> Previous
                  </button>
                  <span className="text-fs-sm text-slate-500">Page {meta.current_page} of {meta.last_page}</span>
                  <button
                    type="button"
                    disabled={page >= meta.last_page}
                    onClick={() => setPage((current) => Math.min(meta.last_page, current + 1))}
                    className="flex items-center gap-1 rounded border border-slate-300 px-3 py-1.5 text-fs-sm text-slate-700 disabled:opacity-40"
                  >
                    Next <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              )}
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
