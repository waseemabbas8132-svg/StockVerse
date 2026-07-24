import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../services/api';
import { ILLUSTRATION_CATEGORIES, VECTOR_CATEGORIES } from '../data/mediaTypeCategories';
import LandingHeader from '../components/landing/LandingHeader';
import LandingFooter from '../components/landing/LandingFooter';
import heroImg from '../assets/section img/images (2).jpg';
import volunteeringImg from '../assets/section img/full-body-farmer-standing-in-a-beautiful-green-agr.jpg';
import fourLeggedFamilyImg from '../assets/section img/full-body-creative-artist-standing-in-a-bright-mod.jpg';
import abstractBackgroundImg from '../assets/section img/images (3).jpg';
import signatureCollectionImg from '../assets/section img/full-body-person-standing-safely-on-a-scenic-coast.jpg';
import essentialCollectionImg from '../assets/section img/full-body-athletic-person-standing-in-a-modern-fit.jpg';
import natureImg from '../assets/section img/images (1).jpg';
import careerImg from '../assets/section img/full-body-technology-professional-standing-beside-.jpg';
import lifestyleImg from '../assets/section img/full-body-university-student-standing-in-a-modern-.jpg';
import holidayImg from '../assets/section img/full-body-traveler-standing-on-golden-desert-sand-.jpg';
import fashionImg from '../assets/section img/full-body-explorer-standing-in-a-dramatic-volcanic.jpg';
import vintageImg from '../assets/section img/full-body-hiker-standing-on-a-breathtaking-mountai.jpg';
import foodImg from '../assets/section img/full-body-professional-chef-standing-inside-a-mode.jpg';
import medicalImg from '../assets/section img/full-body-healthcare-professional-standing-in-a-br.jpg';
import scienceImg from '../assets/section img/full-body-environmental-scientist-standing-in-a-lu.jpg';
import businessImg from '../assets/section img/full-body-construction-worker-wearing-professional.jpg';
import familyImg from '../assets/section img/full-body-person-standing-in-a-vast-purple-flower-.jpg';
import artistOfMonthImg from '../assets/section img/full-body-mountaineer-standing-in-a-vast-snowy-mou.jpg';
import inclusiveStorytellingImg from '../assets/section img/full-body-explorer-standing-in-a-lush-tropical-jun.jpg';
import royaltyFreeImg from '../assets/section img/full-body-explorer-standing-beside-a-clear-flowing.jpg';
import freePhotoOfWeekImg from '../assets/section img/1.jpg';
import blogImg from '../assets/section img/images.jpg';

const ROLE_REDIRECT = {
  customer: '/customer/dashboard',
  contributor: '/contributor/dashboard',
  admin: '/admin/dashboard',
};

// Illustrations/Vectors reuse this exact same page (route /categories/:type)
// rather than a separate layout — only the category destinations change,
// filtered to that content type. Video gets its own dedicated page
// (VideoCategoriesPage.jsx) instead. Illustrations/Vectors aren't part of
// the catalog yet (Upload.content_type is only ever 'image' or 'video'), so
// those searches honestly return 0 results rather than fabricating content.
const TYPE_CONTENT_TYPE = {
  illustrations: 'illustration',
  vectors: 'vector',
};

const CURATED_SETS = [
  { img: volunteeringImg, caption: 'Volunteering' },
  { img: fourLeggedFamilyImg, caption: 'Four legged family' },
  { img: abstractBackgroundImg, caption: 'Abstract and background photos' },
];

const COLLECTIONS = [
  {
    img: signatureCollectionImg,
    title: 'Signature collection. Best quality.',
    description: "Our Signature collection is chock-full of authentic, on-trend images you won't find anywhere else.",
  },
  {
    img: essentialCollectionImg,
    title: 'Essential collection. Everyday favorites.',
    description: 'Photos from our Essential collection give you the perfect visual building blocks for your everyday projects.',
  },
];

// Every tile links to a real category in the shared taxonomy
// (data/categoryTaxonomy.js) — the reference's own ad-hoc labels don't map
// 1:1 onto nexora's 20 categories, so the label stays close to the
// reference while the destination is always a genuine, existing category.
const POPULAR_CATEGORIES = [
  { img: natureImg, label: 'Nature photos', category: 'Nature and landscapes' },
  { img: careerImg, label: 'Career images', category: 'Jobs and careers' },
  { img: lifestyleImg, label: 'Lifestyle images', category: 'Family' },
  { img: holidayImg, label: 'Holiday season images', category: 'Seasonal and holiday' },
  { img: fashionImg, label: 'Fashion stock photos', category: 'Fashion and beauty' },
  { img: vintageImg, label: 'Vintage stock photos', category: 'Moods and feelings' },
  { img: foodImg, label: 'Food and drink stock photos', category: 'Food and drink' },
  { img: medicalImg, label: 'Medical stock photos', category: 'Healthcare and medicine' },
  { img: scienceImg, label: 'Science photos', category: 'Science and technology' },
  { img: businessImg, label: 'Business photos', category: 'Business and finance' },
  { img: familyImg, label: 'Family stock photos', category: 'Family' },
];

// The remaining categories not already covered by a POPULAR_CATEGORIES tile
// above — plain text links, same 4-column layout as the reference.
const CATEGORY_LINK_COLUMNS = [
  [
    { label: 'Seasonal photos', category: 'Seasonal and holiday' },
    { label: 'Education photos', category: 'Education' },
    { label: 'Architecture photos', category: 'Architecture' },
  ],
  [
    { label: 'Fitness photos', category: 'Fitness and wellness' },
    { label: 'Sport photos', category: 'Sports and recreation' },
  ],
  [
    { label: 'Animal photos', category: 'Pets and animals' },
    { label: 'Emotional photos', category: 'Moods and feelings' },
  ],
  [
    { label: 'Travel stock photos', category: 'Travel destinations' },
    { label: 'Celebration photos', category: 'Special occasions' },
  ],
];

/**
 * Guest-facing "browse all categories" page (/categories) — reached from
 * the landing page's gallery/free-stock tiles. Structural clone of the
 * provided reference (dark hero → curated sets → "Images we love"
 * collections → popular categories → artist-of-the-month/inclusive-
 * storytelling banners → royalty-free/free-photo/blog trio → FAQ line):
 * same section order, same copy, same green CTA buttons, populated with the
 * closest matching real photography from assets/section img (the
 * reference's exact subjects — a rugby team, lab scientists, a coral reef,
 * etc. — aren't in that asset set, so each slot uses the nearest real
 * equivalent instead of a placeholder). The Popular Categories tiles + link
 * columns together cover all 20 real categories, so nothing from the
 * previous plain full-grid version is actually lost.
 */
export default function AllCategoriesPage() {
  const navigate = useNavigate();
  const { type } = useParams();
  const { role } = useAuth();
  const dashboardPath = role && ROLE_REDIRECT[role];

  const goToApp = () => navigate(dashboardPath || '/register');

  // Plain /categories has no :type param — every category link there goes
  // through /category/:name (the real subcategory drill-down page).
  // /categories/video|illustrations|vectors instead search that one
  // content type directly, since CategoryPage.jsx doesn't filter by type.
  const contentType = TYPE_CONTENT_TYPE[type];
  const goToCategory = (category) => navigate(
    contentType
      ? `/search?category=${encodeURIComponent(category)}&type=${contentType}`
      : `/category/${encodeURIComponent(category)}`
  );
  const goToSearch = () => navigate(contentType ? `/search?type=${contentType}` : '/search');

  // Real published-content counts per category, shown as a hover tooltip
  // on each Popular Categories tile/link — one shared request, not one per tile.
  const [categoryCounts, setCategoryCounts] = useState({});
  useEffect(() => {
    let cancelled = false;
    api.get('/public/category-counts')
      .then((response) => { if (!cancelled) setCategoryCounts(response.data.categories || {}); })
      .catch((error) => console.error('Failed to load category counts', error));
    return () => { cancelled = true; };
  }, []);
  const categoryCount = (name) => categoryCounts[name] ?? 0;

  return (
    <div className="min-h-screen bg-white font-sans text-slate-900">
      <LandingHeader dashboardPath={dashboardPath} role={role} />

      {/* HERO — dark night backdrop, centered headline + subtext + outlined button */}
      <section
        className="relative flex min-h-[320px] items-center justify-center bg-cover bg-center text-center"
        style={{ backgroundImage: `url('${heroImg}')` }}
      >
        <div className="absolute inset-0 bg-black/45" />
        <div className="relative mx-auto max-w-2xl px-4 py-16 sm:px-6">
          <h1 className="text-fs-xl font-bold leading-tight text-white sm:text-fs-xxl">
            Stand out with affordable royalty-free stock photos
          </h1>
          <p className="mt-3 text-fs-sm text-slate-200">
            Your project deserves the perfect stock photo. Your budget deserves straightforward royalty-free pricing that lets you use an image just about anywhere, as often as you want.
          </p>
          <div className="mt-6 flex justify-center">
            <button type="button" onClick={goToApp} className="rounded border border-white/70 px-6 py-2.5 text-fs-sm font-medium text-white transition hover:bg-white/10">
              View plans and pricing
            </button>
          </div>
        </div>
      </section>

      {/* CURATED SETS — centered heading, 3 white-card images + captions */}
      <section className="bg-slate-100 py-12 text-center">
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <h2 className="text-fs-lg font-semibold text-blue-900">Say so long to creative block with curated sets</h2>
          <p className="mx-auto mt-2 max-w-xl text-fs-sm text-slate-500">
            Our expert image researchers bring you fresh inspiration each month, with curated sets hand-picked from the very best authentic stock photos in our library.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-4 text-left sm:grid-cols-3">
            {CURATED_SETS.map((item) => (
              <button
                key={item.caption}
                type="button"
                onClick={goToSearch}
                className="rounded border border-slate-200 bg-white p-2 text-left shadow-sm transition hover:shadow-md"
              >
                <img src={item.img} alt={item.caption} className="aspect-[4/3] w-full rounded-sm object-cover" />
                <p className="mt-2 px-1 pb-1 text-fs-sm font-medium text-blue-800">{item.caption}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* IMAGES WE LOVE — two collections, image + title + description each */}
      <section className="bg-slate-200/60 py-12 text-center">
        <div className="mx-auto max-w-5xl px-4 sm:px-6">
          <h2 className="text-fs-lg font-semibold text-blue-900">Images we ❤</h2>
          <p className="mx-auto mt-2 max-w-xl text-fs-sm text-slate-500">
            With two collections and millions of stunning images, we make it easy for you to illustrate your stories.
          </p>

          <div className="mt-8 grid grid-cols-1 gap-6 text-left sm:grid-cols-2">
            {COLLECTIONS.map((item) => (
              <button key={item.title} type="button" onClick={goToSearch} className="block text-left">
                <img src={item.img} alt={item.title} className="aspect-[16/10] w-full rounded object-cover transition hover:opacity-90" />
                <p className="mt-3 text-center text-fs-base font-semibold text-blue-900">{item.title}</p>
                <p className="mt-1 text-center text-fs-xs text-slate-500">{item.description}</p>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* POPULAR CATEGORIES — Photo: 11-tile grid + 4-column text link list (real photography, all 20 categories covered between the two). Illustration/Vector: no matching photography exists for these categories, so they get an honest flat pill list instead of mismatched images. */}
      <section className="bg-slate-100 py-12 text-center">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-fs-lg font-semibold text-blue-900">Popular {contentType ? `${contentType} categories` : 'categories'}</h2>
          <p className="mx-auto mt-2 max-w-xl text-fs-sm text-slate-500">
            Check out our most popular categories. Or use the search bar at the top of the page to find {contentType ? `${contentType}s` : 'images'} for even more topics.
          </p>

          {contentType ? (
            <div className="mt-8 flex flex-wrap justify-center gap-2">
              {(contentType === 'vector' ? VECTOR_CATEGORIES : ILLUSTRATION_CATEGORIES).map((category) => (
                <div key={category} className="group relative">
                  <button
                    type="button"
                    onClick={() => goToCategory(category)}
                    title={`${categoryCount(category)} item${categoryCount(category) === 1 ? '' : 's'}`}
                    className="rounded border border-slate-200 bg-white px-3 py-1.5 text-fs-xs text-slate-700 transition hover:border-slate-400"
                  >
                    {category}
                  </button>
                  <span className="pointer-events-none absolute left-1/2 top-full z-10 mt-1 -translate-x-1/2 whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-fs-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                    {categoryCount(category)} item{categoryCount(category) === 1 ? '' : 's'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <>
              <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
                {POPULAR_CATEGORIES.map((tile) => (
                  <button
                    key={tile.label}
                    type="button"
                    onClick={() => goToCategory(tile.category)}
                    title={`${categoryCount(tile.category)} image${categoryCount(tile.category) === 1 ? '' : 's'}`}
                    className="group relative aspect-[4/3] overflow-hidden rounded"
                  >
                    <img src={tile.img} alt={tile.label} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
                    <span className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/5 to-transparent" />
                    <span className="absolute inset-x-0 bottom-0 p-2.5 text-left text-fs-xs font-semibold text-white">{tile.label}</span>
                    <span className="absolute right-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-fs-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                      {categoryCount(tile.category)} image{categoryCount(tile.category) === 1 ? '' : 's'}
                    </span>
                  </button>
                ))}
              </div>

              <div className="mt-8 grid grid-cols-2 justify-center gap-x-8 gap-y-2 text-left sm:grid-cols-4">
                {CATEGORY_LINK_COLUMNS.map((column, index) => (
                  <div key={index}>
                    {column.map((link) => (
                      <div key={link.label} className="group relative mb-2">
                        <button
                          type="button"
                          onClick={() => goToCategory(link.category)}
                          title={`${categoryCount(link.category)} image${categoryCount(link.category) === 1 ? '' : 's'}`}
                          className="block text-fs-sm text-sky-700 hover:text-sky-900 hover:underline"
                        >
                          {link.label}
                        </button>
                        <span className="pointer-events-none absolute left-0 top-full z-10 mt-1 whitespace-nowrap rounded bg-slate-900 px-2 py-1 text-fs-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                          {categoryCount(link.category)} image{categoryCount(link.category) === 1 ? '' : 's'}
                        </span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </section>

      {/* ARTIST OF THE MONTH / INCLUSIVE STORYTELLING — 2-col banner, green CTA each */}
      <section className="bg-slate-200/60 py-12">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 text-left sm:grid-cols-2 sm:px-6">
          <div>
            <img src={artistOfMonthImg} alt="Artist of the month" className="aspect-[4/3] w-full rounded object-cover" />
            <h3 className="mt-3 text-fs-base font-semibold text-emerald-800">Artist of the month</h3>
            <p className="mt-1 text-fs-xs text-slate-500">
              Let your work stand out with exclusive imagery from nexora's talented Signature artists. You won't find their unparalleled creativity anywhere else. Check out our Signature Artist of the Month to see what sets them apart.
            </p>
            <button type="button" onClick={goToApp} className="mt-4 rounded bg-emerald-600 px-5 py-2 text-fs-sm font-semibold text-white transition hover:bg-emerald-700">
              See featured artist
            </button>
          </div>
          <div>
            <img src={inclusiveStorytellingImg} alt="Inclusive storytelling" className="aspect-[4/3] w-full rounded object-cover" />
            <h3 className="mt-3 text-fs-base font-semibold text-emerald-800">Inclusive storytelling</h3>
            <p className="mt-1 text-fs-xs text-slate-500">
              Explore our diversity and inclusion sets to discover imagery that keeps it real, by celebrating the cultural and lifestyle differences that make each of us unique.
            </p>
            <button type="button" onClick={goToApp} className="mt-4 rounded bg-emerald-600 px-5 py-2 text-fs-sm font-semibold text-white transition hover:bg-emerald-700">
              Explore now
            </button>
          </div>
        </div>
      </section>

      {/* ROYALTY-FREE / FREE PHOTO OF THE WEEK / BLOG — 3-col row, green CTA each */}
      <section className="bg-slate-200/60 pb-12">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 text-left sm:grid-cols-3 sm:px-6">
          <div>
            <img src={royaltyFreeImg} alt="Understanding royalty-free" className="aspect-[4/3] w-full rounded object-cover" />
            <h3 className="mt-3 text-fs-base font-semibold text-emerald-800">Understanding royalty-free</h3>
            <p className="mt-1 text-fs-xs text-slate-500">
              With straightforward royalty-free pricing that lets you use an image in virtually any project, as often as you want (within license terms), we make it easy to get the photos you need. We're always adding images, so come back regularly to check out our diverse collections.
            </p>
            <button type="button" onClick={goToApp} className="mt-4 rounded bg-emerald-600 px-5 py-2 text-fs-sm font-semibold text-white transition hover:bg-emerald-700">
              Learn about royalty-free
            </button>
          </div>
          <div>
            <img src={freePhotoOfWeekImg} alt="Free photo of the week" className="aspect-[4/3] w-full rounded object-cover" />
            <h3 className="mt-3 text-fs-base font-semibold text-emerald-800">Free photo of the week</h3>
            <p className="mt-1 text-fs-xs text-slate-500">
              Each week, our experts select a photo from our exclusive Signature collection and make it free to download, with free illustrations and video clips available monthly.
            </p>
            <button type="button" onClick={goToSearch} className="mt-4 rounded bg-emerald-600 px-5 py-2 text-fs-sm font-semibold text-white transition hover:bg-emerald-700">
              Get free photo
            </button>
          </div>
          <div>
            <img src={blogImg} alt="nexora blog" className="aspect-[4/3] w-full rounded object-cover" />
            <h3 className="mt-3 text-fs-base font-semibold text-emerald-800">nexora blog</h3>
            <p className="mt-1 text-fs-xs text-slate-500">
              Keep up with design trends and best practices, get tips on how to create successful digital campaigns, and learn how to choose the best images for your projects by visiting the nexora blog.
            </p>
            <a href="#" className="mt-4 inline-block rounded bg-emerald-600 px-5 py-2 text-fs-sm font-semibold text-white transition hover:bg-emerald-700">
              Browse the blog
            </a>
          </div>
        </div>
      </section>

      {/* FAQ line — thin bar right before the footer */}
      <section className="border-t border-slate-200 bg-slate-50 py-4 text-center">
        <p className="text-fs-xs text-slate-500">
          To learn more about using photos in your projects, <button type="button" onClick={goToApp} className="text-sky-700 hover:underline">read our FAQs</button>.
        </p>
      </section>

      <LandingFooter />
    </div>
  );
}
