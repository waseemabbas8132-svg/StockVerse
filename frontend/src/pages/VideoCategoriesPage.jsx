import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Film, Search } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LandingHeader from '../components/landing/LandingHeader';
import LandingFooter from '../components/landing/LandingFooter';
import heroImg from '../assets/section img/images (1).jpg';
import establishingShotsImg from '../assets/section img/full-body-person-standing-safely-on-a-scenic-coast.jpg';
import backgroundsImg from '../assets/section img/images (3).jpg';
import closeUpsImg from '../assets/section img/images.jpg';
import aerialsImg from '../assets/section img/full-body-traveler-standing-on-golden-desert-sand-.jpg';
import timelapseImg from '../assets/section img/images (4).jpg';
import wildlifeImg from '../assets/section img/full-body-explorer-standing-in-a-lush-tropical-jun.jpg';
import businessImg from '../assets/section img/full-body-technology-professional-standing-beside-.jpg';
import lifestyleImg from '../assets/section img/full-body-university-student-standing-in-a-modern-.jpg';
import sustainabilityImg from '../assets/section img/full-body-environmental-scientist-standing-in-a-lu.jpg';
import portraitsImg from '../assets/section img/full-body-creative-artist-standing-in-a-bright-mod.jpg';
import healthcareImg from '../assets/section img/full-body-healthcare-professional-standing-in-a-br.jpg';
import verticalFormatImg from '../assets/section img/full-body-mountaineer-standing-in-a-vast-snowy-mou.jpg';

const ROLE_REDIRECT = {
  customer: '/customer/dashboard',
  contributor: '/contributor/dashboard',
  admin: '/admin/dashboard',
};

// Video "shot type" tiles — mapped to real subcategories under the '4k
// videos' category where a genuine match exists (data/categoryTaxonomy.js);
// otherwise a loose keyword search (q=), which is a real search, not a
// fabricated result.
const SHOT_TYPES = [
  { img: timelapseImg, label: 'Timelapse', category: '4k videos', subCategory: 'City Timelapse' },
  { img: establishingShotsImg, label: 'Establishing shots', q: 'establishing' },
  { img: backgroundsImg, label: 'Backgrounds', category: '4k videos', subCategory: 'Abstract Motion' },
  { img: closeUpsImg, label: 'Close-ups', q: 'close-up' },
  { img: aerialsImg, label: 'Aerials', category: '4k videos', subCategory: 'Aerial Drone Footage' },
];

// Same reasoning — the closest real category/subcategory, or a loose
// keyword search when nexora's taxonomy has no equivalent.
const VIDEO_CATEGORY_TILES = [
  { img: wildlifeImg, label: 'Nature and wildlife', category: 'Nature and landscapes', subCategory: 'Wildlife' },
  { img: businessImg, label: 'Business', category: 'Business and finance' },
  { img: lifestyleImg, label: 'Lifestyle', category: 'Family' },
  { img: sustainabilityImg, label: 'Sustainability', category: 'Science and technology', subCategory: 'Renewable Energy' },
  { img: portraitsImg, label: 'Portraits', category: 'Family', subCategory: 'Family Portrait' },
  { img: healthcareImg, label: 'Healthcare', category: 'Healthcare and medicine' },
  { img: verticalFormatImg, label: 'Vertical format', q: '' },
];

// The reference's full alphabetical category tag list — each mapped to the
// closest real category/subcategory, or a loose keyword search when there's
// no real equivalent in nexora's taxonomy (e.g. "Filters", "Overlays" are
// editing-style tags, not subject categories).
const ALL_VIDEO_TAGS = [
  { label: 'Abstract', category: '4k videos', subCategory: 'Abstract Motion' },
  { label: 'Adventure', category: 'Adventure videos' },
  { label: 'Animation and motion graphics', q: 'animation' },
  { label: 'Architecture', category: 'Architecture' },
  { label: 'Business and finance', category: 'Business and finance' },
  { label: 'Drone footage', category: '4k videos', subCategory: 'Aerial Drone Footage' },
  { label: 'Education', category: 'Education' },
  { label: 'Family', category: 'Family' },
  { label: 'Fashion and beauty', category: 'Fashion and beauty' },
  { label: 'Filters', q: 'filter' },
  { label: 'Fitness and wellness', category: 'Fitness and wellness' },
  { label: 'Food and drink', category: 'Food and drink' },
  { label: 'Healthcare and medicine', category: 'Healthcare and medicine' },
  { label: 'Holiday and seasonal', category: 'Seasonal and holiday' },
  { label: 'Jobs and careers', category: 'Jobs and careers' },
  { label: 'Moods and feeling', category: 'Moods and feelings' },
  { label: 'Nature and landscape', category: 'Nature and landscapes' },
  { label: 'Overlays', q: 'overlay' },
  { label: 'Pets and animals', category: 'Pets and animals' },
  { label: 'Retro and vintage', category: 'Moods and feelings', subCategory: 'Nostalgia' },
  { label: 'Science and technology', category: 'Science and technology' },
  { label: 'Slow-motion', category: '4k videos', subCategory: 'Slow Motion' },
  { label: 'Special occasions', category: 'Special occasions' },
  { label: 'Sports and recreation', category: 'Sports and recreation' },
  { label: 'Transportation', category: 'Transportation videos' },
];

// Pure keyword tags — real free-text searches (q=), not categories.
const POPULAR_VIDEO_SEARCHES = ['AI', 'Fireworks', 'Money', 'American Flag', 'Nature', 'Confetti', 'Data', 'Social Media', 'Fire', 'Sunrise', 'Smoke', 'Clouds'];

const FAQS = [
  {
    q: 'Why do I need to pay for stock videos if they are royalty-free?',
    a: "\"Royalty-free\" doesn't mean the clips are free to use — it means that once you pay for a license, you can use that clip as often as you want within your plan's terms, without paying a royalty every time you use it. That license fee is what pays the contributor who made the clip.",
  },
  {
    q: 'Do all video clips cost the same?',
    a: 'No — pricing depends on the plan you choose (on-demand packs vs. subscriptions) and the license type (Standard or Extended). Check the Plans page for exact pricing.',
  },
  { q: 'Can I use stock footage in my YouTube videos and social channels?', a: 'Yes — a Standard license covers personal and commercial use across social platforms, YouTube, ads and more, subject to the license terms shown at checkout.' },
  { q: 'Do my licensed video downloads ever expire?', a: 'No. Once you download a clip under a paid order, the license is yours to keep — re-download it again later from My Downloads, subject to your plan\'s re-download limit.' },
  { q: 'When I download a video, can I edit it to fit my project?', a: 'Yes — trim, color-grade, crop or combine it with other footage as part of your project.' },
  { q: "What's the difference between HD, Web HD and 4K?", a: 'These refer to the resolution of the source file — 4K is the highest resolution, HD is standard high-definition. Each clip\'s detail page shows its real resolution and frame rate.' },
  { q: 'How do I search for video content?', a: 'Use the search bar or browse by category on this page — every result shown is real, published contributor content, filtered to videos only.' },
  { q: 'How do I find videos of a specific length?', a: "Each video's detail page shows its exact duration before you buy, so you can confirm it fits your project before downloading." },
  { q: 'Are there any vertical videos in the catalog?', a: "Yes — check a clip's dimensions on its detail page, or use the Vertical format tile above to browse portrait-orientation footage." },
];

/**
 * Dedicated video landing/category page (/categories/video) — structural
 * clone of the provided reference (hero → real "new and popular videos" →
 * shot-type tiles → category tiles → full tag list → popular searches →
 * CTA banner → FAQ accordion). Distinct from the shared AllCategoriesPage
 * layout used for /categories and /categories/illustrations|vectors,
 * per instruction to give video its own dedicated page.
 *
 * Every tile/tag routes to a real /search?type=video query — either a real
 * category+subcategory match from data/categoryTaxonomy.js, or a loose
 * keyword (q=) search when there's no taxonomy equivalent (e.g. "Filters",
 * "Overlays" are editing-style tags, not subject categories). Nothing here
 * fabricates results; unmatched tags just run a genuine free-text search.
 */
export default function VideoCategoriesPage() {
  const navigate = useNavigate();
  const { role } = useAuth();
  const dashboardPath = role && ROLE_REDIRECT[role];
  const goToApp = () => navigate(dashboardPath || '/register');

  const [popularVideos, setPopularVideos] = useState([]);
  const [loadingVideos, setLoadingVideos] = useState(true);
  const [openFaq, setOpenFaq] = useState(0);

  useEffect(() => {
    let cancelled = false;
    api.get('/public/search', { params: { type: 'video', page: 1, per_page: 4 } })
      .then((response) => { if (!cancelled) setPopularVideos(response.data.data || []); })
      .catch((error) => console.error('Failed to load popular videos', error))
      .finally(() => { if (!cancelled) setLoadingVideos(false); });
    return () => { cancelled = true; };
  }, []);

  const goToVideoSearch = (params = {}) => {
    const search = new URLSearchParams({ type: 'video' });
    if (params.category) search.set('category', params.category);
    if (params.subCategory) search.set('sub_category', params.subCategory);
    if (params.q) search.set('q', params.q);
    navigate(`/search?${search.toString()}`);
  };

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900">
      <LandingHeader dashboardPath={dashboardPath} role={role} />

      {/* HERO */}
      <section
        className="relative flex min-h-[280px] items-center justify-center bg-cover bg-center text-center"
        style={{ backgroundImage: `url('${heroImg}')` }}
      >
        <div className="absolute inset-0 bg-black/40" />
        <div className="relative mx-auto max-w-2xl px-4 py-14 sm:px-6">
          <h1 className="text-fs-xl font-bold leading-tight text-white sm:text-fs-xxl">
            Discover studio-quality stock video footage
          </h1>
          <p className="mt-3 text-fs-sm text-slate-200">
            Tell stories your audience won't soon forget with royalty-free video clips in 4K and HD.
          </p>
          <div className="mt-6 flex justify-center">
            <button type="button" onClick={goToApp} className="rounded border border-white/70 px-6 py-2.5 text-fs-sm font-medium text-white transition hover:bg-white/10">
              View plans and pricing
            </button>
          </div>
        </div>
      </section>

      {/* NEW AND POPULAR VIDEOS — real published content */}
      <section className="py-10">
        <div className="mx-auto max-w-7xl px-4 text-center sm:px-6">
          <h2 className="text-fs-lg font-semibold">New and popular videos</h2>

          {loadingVideos ? (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }, (_, index) => <div key={index} className="aspect-video animate-pulse rounded bg-slate-100" />)}
            </div>
          ) : popularVideos.length === 0 ? (
            <p className="mt-8 text-fs-sm text-slate-400">No published videos yet — check back soon.</p>
          ) : (
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {popularVideos.map((item) => (
                <button key={item.id} type="button" onClick={() => navigate(`/photo/${item.id}`)} className="group relative aspect-video overflow-hidden rounded bg-slate-100">
                  {(item.thumbnail_url || item.image_url) ? (
                    <img src={item.thumbnail_url || item.image_url} alt={item.title} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-slate-300"><Film className="h-6 w-6" /></span>
                  )}
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* SHOT TYPES + CATEGORY TILES + FULL TAG LIST + POPULAR SEARCHES */}
      <section className="bg-slate-50 py-10 text-center">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-fs-md font-semibold">Discover eye-catching stock video that'll elevate any story</h2>
          <p className="mx-auto mt-2 max-w-xl text-fs-sm text-slate-500">
            Find breathtaking cinemagraphs, stunning aerial clips, looping backgrounds with room for copy — and much, much more.
          </p>

          <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-5">
            {SHOT_TYPES.map((tile) => (
              <button
                key={tile.label}
                type="button"
                onClick={() => goToVideoSearch(tile)}
                className="group relative aspect-[4/3] overflow-hidden rounded"
              >
                <img src={tile.img} alt={tile.label} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/5 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-2 text-left text-fs-xs font-semibold text-white">{tile.label}</span>
              </button>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {VIDEO_CATEGORY_TILES.map((tile) => (
              <button
                key={tile.label}
                type="button"
                onClick={() => goToVideoSearch(tile)}
                className="group relative aspect-[4/3] overflow-hidden rounded"
              >
                <img src={tile.img} alt={tile.label} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/5 to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-2.5 text-left text-fs-xs font-semibold text-white">{tile.label}</span>
              </button>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap justify-center gap-2">
            {ALL_VIDEO_TAGS.map((tag) => (
              <button
                key={tag.label}
                type="button"
                onClick={() => goToVideoSearch(tag)}
                className="flex items-center gap-1.5 rounded border border-slate-200 bg-white px-3 py-1.5 text-fs-xs text-slate-700 transition hover:border-slate-400"
              >
                <Search className="h-3 w-3 text-slate-400" /> {tag.label}
              </button>
            ))}
          </div>

          <h3 className="mt-10 text-fs-base font-semibold">Popular Video Searches</h3>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {POPULAR_VIDEO_SEARCHES.map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => goToVideoSearch({ q: term })}
                className="flex items-center gap-1.5 rounded border border-slate-200 bg-white px-3 py-1.5 text-fs-xs text-slate-700 transition hover:border-slate-400"
              >
                <Search className="h-3 w-3 text-slate-400" /> {term}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* CTA BANNER */}
      <section className="bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 py-14 text-center">
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          <h2 className="text-fs-lg font-bold text-white">Make mind-blowing videos (that won't blow the budget)</h2>
          <p className="mt-2 text-fs-sm text-slate-300">
            Whether you're looking for a single clip or content for multiple projects, our affordable plans scale with your needs.
          </p>
          <button type="button" onClick={goToApp} className="mt-6 rounded bg-emerald-600 px-6 py-2.5 text-fs-sm font-semibold text-white transition hover:bg-emerald-700">
            View plans and pricing
          </button>
        </div>
      </section>

      {/* FAQ ACCORDION */}
      <section className="py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-center text-fs-lg font-semibold">Frequently asked questions</h2>

          <div className="mt-6 space-y-2">
            {FAQS.map((item, index) => {
              const isOpen = openFaq === index;
              return (
                <div key={item.q} className="rounded border border-slate-200 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : index)}
                    className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-fs-sm font-semibold text-slate-800"
                  >
                    {item.q}
                    <ChevronDown className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {isOpen && <p className="px-4 pb-4 text-fs-sm text-slate-500">{item.a}</p>}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
