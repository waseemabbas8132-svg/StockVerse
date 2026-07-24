import { useNavigate } from 'react-router-dom';
import { FileText, Images, PiggyBank, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CATEGORIES } from '../data/categoryTaxonomy';
import LandingHeader from '../components/landing/LandingHeader';
import LandingFooter from '../components/landing/LandingFooter';
import heroCoastImg from '../assets/section img/full-body-person-standing-safely-on-a-scenic-coast.jpg';
import tileVideoImg from '../assets/section img/full-body-explorer-standing-beside-a-clear-flowing.jpg';
import tilePhotosImg from '../assets/section img/1.jpg';
import tileIllustrationsImg from '../assets/section img/360_F_2026782239_WJdmaUd1leG3Wc8jX8wgEBrh1dWN7zy1.jpg';
import tileVectorsImg from '../assets/section img/images (3).jpg';
import differenceImg from '../assets/section img/full-body-hiker-standing-on-a-breathtaking-mountai.jpg';
import galleryCreativeImg from '../assets/section img/full-body-creative-artist-standing-in-a-bright-mod.jpg';
import galleryHealthImg from '../assets/section img/full-body-healthcare-professional-standing-in-a-br.jpg';
import galleryNatureImg from '../assets/section img/full-body-farmer-standing-in-a-beautiful-green-agr.jpg';
import galleryTravelImg from '../assets/section img/full-body-traveler-standing-on-golden-desert-sand-.jpg';
import gallerySportsImg from '../assets/section img/full-body-athletic-person-standing-in-a-modern-fit.jpg';
import bannerImg from '../assets/section img/full-body-university-student-standing-in-a-modern-.jpg';
import freePhotoImg from '../assets/section img/full-body-explorer-standing-in-a-lush-tropical-jun.jpg';
import freeIllustrationImg from '../assets/section img/images.jpg';
import freeVideoImg from '../assets/section img/full-body-mountaineer-standing-in-a-vast-snowy-mou.jpg';

const ROLE_REDIRECT = {
  customer: '/customer/dashboard',
  contributor: '/contributor/dashboard',
  admin: '/admin/dashboard',
};

const HERO_IMAGE = heroCoastImg;

// Video/Illustrations/Vectors route into the exact same AllCategoriesPage
// layout (via /categories/:type) — same 20 real categories, just filtered
// to that content type. Photos keeps going to the plain /categories page.
const FIND_VISUALS_TILES = [
  { label: 'Video', img: tileVideoImg, to: '/categories/video' },
  { label: 'Photos', img: tilePhotosImg, to: '/categories' },
  { label: 'Illustrations', img: tileIllustrationsImg, to: '/categories/illustrations' },
  { label: 'Vectors', img: tileVectorsImg, to: '/categories/vectors' },
];

const GALLERY_ITEMS = [
  { img: galleryCreativeImg, caption: 'Creative careers' },
  { img: galleryHealthImg, caption: 'Health & people' },
  { img: galleryNatureImg, caption: 'Natural world' },
  { img: galleryTravelImg, caption: 'Travel & adventure' },
  { img: gallerySportsImg, caption: 'Sports & fitness' },
];

// The shared 20-category taxonomy (data/categoryTaxonomy.js) — the same
// list contributors pick from when uploading — chunked into 4 columns.
// Each links to /category/:name (structural clone of category.html), which
// is now always a genuine filtered search (see CategoryPage.jsx).
const CATEGORY_COLUMNS = [
  CATEGORIES.slice(0, 5),
  CATEGORIES.slice(5, 10),
  CATEGORIES.slice(10, 15),
  CATEGORIES.slice(15, 20),
];

const BANNER_IMAGE = bannerImg;

const FREE_STOCK_ITEMS = [
  { img: freePhotoImg, caption: 'Free photos' },
  { img: freeIllustrationImg, caption: 'Free illustrations' },
  { img: freeVideoImg, caption: 'Free video clips' },
];

/**
 * Public guest landing page ("/") — structural clone of the provided iStock
 * reference (hero → find-visuals tiles → differentiators → category browse
 * → community banner → free-downloads promo → footer): same section order,
 * same layout proportions, same type scale (fs-xs..fs-xxl), same Inter font,
 * now populated with real photography from assets/section img.
 *
 * Deliberately does NOT auto-redirect an already-logged-in visitor away —
 * a stored session shouldn't make this page unreachable, it should just
 * change what the CTAs point to (their dashboard instead of /register).
 */
export default function LandingPage() {
  const navigate = useNavigate();
  const { role } = useAuth();
  const dashboardPath = role && ROLE_REDIRECT[role];

  const goToApp = () => navigate(dashboardPath || '/register');

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900">
      <LandingHeader dashboardPath={dashboardPath} role={role} />

      {/* HERO — .hero-banner: min-height 320px, py-5, col-lg-7 width cap, h1 = fs-xxl (fs-xl on mobile) */}
      <section
        className="relative flex min-h-[320px] items-center bg-cover bg-center"
        style={{ backgroundImage: `url('${HERO_IMAGE}')` }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-black/15 to-black/35" />
        <div className="relative mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
          <div className="max-w-[58%] max-sm:max-w-full">
            <h1 className="text-fs-xl font-bold leading-tight text-white sm:text-fs-xxl">
              Discover new visuals with every visit
            </h1>
            <p className="mt-3 max-w-lg text-fs-base text-slate-200">
              Each day, our global creators submit exceptional images and video to nexora's creative library, where our AI review pipeline authenticates and curates the top selects for you to license.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button type="button" onClick={goToApp} className="rounded bg-rose-600 px-5 py-2.5 text-fs-sm font-medium text-white transition hover:bg-rose-700">
                {dashboardPath ? 'Go to my dashboard' : 'Get started free'}
              </button>
              {!dashboardPath && (
                <button type="button" onClick={() => navigate('/login')} className="rounded border border-white/40 px-5 py-2.5 text-fs-sm font-medium text-white transition hover:bg-white/10">
                  Sign in
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* FIND VISUALS — .section-py.text-center, bg var(--color-section-bg); h5 default size (20px) with inline link */}
      <section className="bg-slate-100 py-12 text-center">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h5 className="mb-3 text-xl font-semibold">
            Find high-quality visuals, at the right price. <button type="button" onClick={goToApp} className="text-rose-600 hover:underline">View plans and pricing</button>
          </h5>
          <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 px-4 py-1.5 text-fs-sm">
            <ShieldCheck className="h-4 w-4" /> Choose with confidence from a library free from AI-generated content
          </span>

          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {FIND_VISUALS_TILES.map((tile) => (
              <button
                key={tile.label}
                type="button"
                onClick={() => navigate(tile.to)}
                className="group relative aspect-[4/3] overflow-hidden rounded bg-cover bg-center"
                style={{ backgroundImage: `url('${tile.img}')` }}
              >
                <div className="absolute inset-0 bg-black/[.28] transition group-hover:bg-black/[.42]" />
                <span className="absolute inset-x-0 bottom-0 p-3 text-left text-fs-base font-semibold text-white">{tile.label}</span>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* THE NEXORA DIFFERENCE — row align-items-center g-5, col-lg-6 text + col-lg-6 single image */}
      <section className="py-12">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-center gap-10 px-4 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="mb-3 text-fs-xl font-semibold">The nexora difference</h2>
            <p className="mb-4 text-fs-base text-slate-500">
              As the original stock content site created by creatives for creatives, we get you. You need unique images and videos that connect with your audience, at prices that fit your budget. We've got all that — and more.
            </p>

            <div className="mb-4 flex gap-3">
              <Images className="h-6 w-6 shrink-0" />
              <div>
                <strong className="text-fs-base font-semibold">AI-reviewed content</strong>
                <p className="mb-0 text-fs-sm text-slate-500">Every upload passes an automated quality and authenticity review. <button type="button" onClick={goToApp} className="text-rose-600 hover:underline">Learn more ›</button></p>
              </div>
            </div>
            <div className="mb-4 flex gap-3">
              <PiggyBank className="h-6 w-6 shrink-0" />
              <div>
                <strong className="text-fs-base font-semibold">Affordable pricing</strong>
                <p className="mb-0 text-fs-sm text-slate-500">Value and premium-quality — never sacrifice one for the other. <button type="button" onClick={goToApp} className="text-rose-600 hover:underline">View plans ›</button></p>
              </div>
            </div>
            <div className="mb-4 flex gap-3">
              <FileText className="h-6 w-6 shrink-0" />
              <div>
                <strong className="text-fs-base font-semibold">Easy, comprehensive licensing</strong>
                <p className="mb-0 text-fs-sm text-slate-500">Commercial-use content backed by industry-leading coverage. <a href="#" className="text-rose-600 hover:underline">See licensing details ›</a></p>
              </div>
            </div>
            <div className="flex gap-3">
              <ShieldCheck className="h-6 w-6 shrink-0" />
              <div>
                <strong className="text-fs-base font-semibold">Safe visual library</strong>
                <p className="mb-0 text-fs-sm text-slate-500">No AI-generated content is accepted from contributors — only visuals you can trust. <button type="button" onClick={goToApp} className="text-rose-600 hover:underline">Start your search ›</button></p>
              </div>
            </div>
          </div>
          <img src={differenceImg} alt="The nexora difference" className="w-full rounded" />
        </div>
      </section>

      {/* CREATE YOUR BEST WORK — bg section, h2 = fs-xl centered, 5-item gallery col-md-4 wrap, then h3 = fs-lg + 4-col category links */}
      <section className="bg-slate-100 py-12 text-center">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-fs-xl font-semibold">Create your best work, with the best royalty-free content</h2>
          <p className="mb-8 text-fs-base text-slate-500">Unique hand-picked photos, affordable HD and 4K video clips, editable vectors — and much, much more. You'll find it all, right here.</p>

          <div className="grid grid-cols-1 gap-4 text-left sm:grid-cols-3">
            {GALLERY_ITEMS.map((item) => (
              <button key={item.caption} type="button" onClick={() => navigate('/categories')} className="block text-left">
                <img src={item.img} alt={item.caption} className="mb-2 aspect-[360/220] w-full rounded object-cover transition hover:opacity-90" />
                <p className="text-fs-base font-medium">{item.caption}</p>
              </button>
            ))}
          </div>

          <h3 className="mb-4 mt-10 text-fs-lg font-semibold">Browse all categories</h3>
          <div className="grid grid-cols-2 justify-center gap-x-8 gap-y-2 text-left sm:grid-cols-4">
            {CATEGORY_COLUMNS.map((column, index) => (
              <div key={index}>
                {column.map((category) => (
                  <button
                    key={category}
                    type="button"
                    onClick={() => navigate(`/category/${encodeURIComponent(category)}`)}
                    className="mb-2 block text-fs-sm text-slate-700 hover:text-rose-600 hover:underline"
                  >
                    {category}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* INCLUSIVE STORYTELLING BANNER — rounded overflow-hidden row, col-md-6 image (p-0) + col-md-6 text (p-4) */}
      <section className="py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="grid grid-cols-1 overflow-hidden rounded bg-slate-100 sm:grid-cols-2">
            <img src={BANNER_IMAGE} alt="Inclusive storytelling" className="h-full w-full object-cover" />
            <div className="p-6">
              <h3 className="text-fs-lg font-semibold">Inclusive Storytelling</h3>
              <p className="text-fs-base text-slate-500">Build connections through visual content</p>
              <button type="button" onClick={goToApp} className="text-fs-sm font-medium text-rose-600 hover:underline">Explore ›</button>
            </div>
          </div>
        </div>
      </section>

      {/* FREE STOCK — bg section, h3 = fs-lg centered, 3-col row, plain image + caption (no card chrome) */}
      <section className="bg-slate-100 py-12 text-center">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h3 className="text-fs-lg font-semibold">Get free stock photos, illustrations and videos</h3>
          <p className="mb-8 text-fs-base text-slate-500">Each week, our experts select a photo from our exclusive Signature collection and make it free to download, with free illustrations and video clips available monthly.</p>

          <div className="grid grid-cols-1 gap-4 text-left sm:grid-cols-3">
            {FREE_STOCK_ITEMS.map((item) => (
              <button key={item.caption} type="button" onClick={() => navigate('/categories')} className="block text-left">
                <img src={item.img} alt={item.caption} className="mb-2 aspect-[360/240] w-full rounded object-cover transition hover:opacity-90" />
                <p className="text-center text-fs-base font-medium">{item.caption}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      <LandingFooter />
    </div>
  );
}
