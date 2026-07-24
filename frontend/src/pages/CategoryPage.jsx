import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ChevronRight, Film, Image as ImageIcon } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { CATEGORIES, CATEGORY_TAXONOMY } from '../data/categoryTaxonomy';
import { CATEGORY_HERO_IMAGES } from '../data/categoryImages';
import LandingHeader from '../components/landing/LandingHeader';
import LandingFooter from '../components/landing/LandingFooter';

const ROLE_REDIRECT = {
  customer: '/customer/dashboard',
  contributor: '/contributor/dashboard',
  admin: '/admin/dashboard',
};

// Category names/colors/blurbs/subcategories now come from the shared
// data/categoryTaxonomy.js — the SAME 20-category taxonomy contributors
// pick from when uploading (see useAssetMetadataForm.js), so "most popular"
// below is a genuine, always-real filter: whatever a contributor tags as
// e.g. "Jobs and careers" now IS the exact category this page searches for.
// (Content saved under the old, narrower 13-category taxonomy before this
// change won't match the new names — that's a one-time transition, not an
// ongoing gap; new uploads are unified going forward.)
const FALLBACK_META = { color: '4a5568', blurb: 'Browse royalty-free stock photos in this category.', subcategories: [] };
const ALL_CATEGORY_NAMES = CATEGORIES;

/** orientation label from width/height, same helper as SearchResultsPage. */
function orientationOf(item) {
  if (!item.width || !item.height) return null;
  if (item.width === item.height) return 'square';
  return item.width > item.height ? 'horizontal' : 'vertical';
}

/** Deterministic real-photo background for a subcategory tile — Lorem
 * Picsum (like placehold.co, a no-auth, widely-used placeholder image CDN)
 * seeded on category+term so the same tile always gets the same photo
 * instead of a new random one on every render/reload. */
function subcategoryImage(category, term) {
  const seed = encodeURIComponent(`${category}-${term}`);
  return `https://picsum.photos/seed/${seed}/400/300`;
}

// Subcategory tiles/pills are real taxonomy values (SUBCATEGORIES_BY_CATEGORY),
// the exact same list a contributor picks from as Category 2 — so this is a
// genuine sub_category filter, not a loose keyword search.
function searchLink(category, subCategory) {
  const params = new URLSearchParams();
  params.set('category', category);
  if (subCategory) params.set('sub_category', subCategory);
  return `/search?${params.toString()}`;
}

/**
 * Category landing page — structural clone of the reference category.html:
 * colored hero + breadcrumb, H1 + blurb, a full photo-tile grid of every
 * sub-category (all 24 per category, 6-across, real photographic
 * backgrounds), "most popular" photo grid (real published content via GET
 * /public/search, when this category has a genuine filter to run), and a
 * category-hopping section. Sub-category tiles route into /search with
 * real filters where nexora's catalog actually supports one.
 */
export default function CategoryPage() {
  const navigate = useNavigate();
  const { category: rawCategory } = useParams();
  const { role } = useAuth();
  const dashboardPath = role && ROLE_REDIRECT[role];

  const category = ALL_CATEGORY_NAMES.find((name) => name.toLowerCase() === (rawCategory || '').toLowerCase()) || rawCategory;
  const meta = CATEGORY_TAXONOMY[category] || FALLBACK_META;
  const heroImage = CATEGORY_HERO_IMAGES[category];

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [counts, setCounts] = useState({ categories: {}, subcategories: {} });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get('/public/search', { params: { page: 1, category } })
      .then((response) => {
        if (cancelled) return;
        setItems((response.data.data || []).slice(0, 9));
        setTotal(response.data.meta?.total ?? 0);
      })
      .catch((error) => console.error('Failed to load category photos', error))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [category]);

  // Real published-content counts per category/subcategory, shown as a
  // hover tooltip on each tile/pill below — one shared request, not one per tile.
  useEffect(() => {
    let cancelled = false;
    api.get('/public/category-counts')
      .then((response) => { if (!cancelled) setCounts({ categories: response.data.categories || {}, subcategories: response.data.subcategories || {} }); })
      .catch((error) => console.error('Failed to load category counts', error));
    return () => { cancelled = true; };
  }, []);

  const subcategoryCount = (term) => counts.subcategories[category]?.[term] ?? 0;
  const categoryCount = (name) => counts.categories[name] ?? 0;

  const otherCategories = ALL_CATEGORY_NAMES.filter((name) => name !== category);

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900">
      <LandingHeader dashboardPath={dashboardPath} role={role} />

      {/* HERO / BREADCRUMB — min-height 220px, a real photo where one genuinely fits the category, plain brand color otherwise */}
      <section
        className="flex min-h-[220px] items-end bg-cover bg-center"
        style={heroImage
          ? { backgroundImage: `linear-gradient(rgba(15,23,42,0.25), rgba(15,23,42,0.5)), url('${heroImage}')` }
          : { backgroundColor: `#${meta.color}` }}
      >
        <div className="mx-auto w-full max-w-7xl px-4 pb-4 sm:px-6">
          <div className="flex w-full items-end justify-between pb-2">
            <span className="flex items-center gap-1 text-fs-sm text-white/90">
              Stock Photos <ChevronRight className="h-3.5 w-3.5" /> {category}
            </span>
            <button type="button" onClick={() => navigate('/search')} className="text-fs-sm text-white/90 hover:text-white hover:underline">
              Most Popular
            </button>
          </div>
        </div>
      </section>

      <section className="py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h1 className="text-fs-xl font-semibold">{category} stock photos, images &amp; pictures</h1>
          <p className="mt-2 max-w-3xl text-fs-base text-slate-500">{meta.blurb}</p>

          {meta.subcategories.length > 0 && (
            <div className="mt-8 grid grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-6">
              {meta.subcategories.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => navigate(searchLink(category, term))}
                  title={`${subcategoryCount(term)} image${subcategoryCount(term) === 1 ? '' : 's'}`}
                  className="group relative flex aspect-[4/3] items-center justify-center overflow-hidden text-center font-semibold text-white"
                >
                  <img
                    src={subcategoryImage(category, term)}
                    alt={term}
                    loading="lazy"
                    className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <span className="absolute inset-0 bg-black/35 transition group-hover:bg-black/45" />
                  <span className="relative px-2 text-fs-sm">{term}</span>
                  <span className="absolute right-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-fs-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                    {subcategoryCount(term)} image{subcategoryCount(term) === 1 ? '' : 's'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* MOST POPULAR — real published content when this category has a genuine filter; honest empty state otherwise */}
      <section className="bg-slate-50 py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-fs-lg font-semibold">Most popular {category.toLowerCase()} photos</h2>
          <p className="mb-6 text-fs-base text-slate-500">These eye-catching photos have a recognizable quality and universal appeal that connects with audiences everywhere.</p>

          {loading ? (
            <div className="columns-2 gap-4 md:columns-3">
              {Array.from({ length: 6 }, (_, index) => (
                <div key={index} className="mb-4 break-inside-avoid">
                  <div className="aspect-[4/3] w-full animate-pulse rounded bg-slate-200" />
                  <div className="mt-2 h-3.5 w-4/5 animate-pulse rounded bg-slate-200" />
                </div>
              ))}
            </div>
          ) : items.length === 0 ? (
            <p className="py-16 text-center text-fs-sm text-slate-400">
              No published {category.toLowerCase()} photos yet — check back soon.
            </p>
          ) : (
            <div className="columns-2 gap-4 md:columns-3">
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

          {total > items.length && (
            <div className="mt-8 text-center">
              <button
                type="button"
                onClick={() => navigate(searchLink(category))}
                className="rounded border border-slate-300 px-6 py-2.5 text-fs-sm font-medium text-slate-800 hover:border-slate-400"
              >
                View more
              </button>
            </div>
          )}
        </div>
      </section>

      {/* OTHER CATEGORIES — the same 20-name set, for category hopping */}
      <section className="py-12">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6">
          <h3 className="mb-6 text-fs-lg font-semibold">Explore more categories</h3>
          <div className="flex flex-wrap justify-center gap-2">
            {otherCategories.map((name) => (
              <div key={name} className="group relative">
                <button
                  type="button"
                  onClick={() => navigate(`/category/${encodeURIComponent(name)}`)}
                  title={`${categoryCount(name)} image${categoryCount(name) === 1 ? '' : 's'}`}
                  className="rounded-full border border-slate-200 px-4 py-1.5 text-fs-sm text-slate-700 hover:border-slate-400"
                >
                  {name}
                </button>
                <span className="pointer-events-none absolute left-1/2 top-full z-10 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-fs-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                  {categoryCount(name)} image{categoryCount(name) === 1 ? '' : 's'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
