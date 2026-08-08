import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Folder, Sparkles, X } from 'lucide-react';
import CustomerProfileDrawer from '../customer/CustomerProfileDrawer';

// Verbatim structural clone of the reference header — same nav row (Video /
// Photos / Illustrations / Vectors / Music / AI Generator / Resources), same
// mega-menu column layout and example copy for the items the reference
// itself shows content for. This pass is explicitly "match the reference
// text exactly, don't reword it" — brand text stays "iStock" / "Getty
// Images" as given, not swapped to nexora yet.
const MEGA_MENUS = {
  video: {
    label: 'Video',
    columns: [
      { title: 'Curated content', items: ['Signature collection', 'Essentials collection', 'Raksha Bandhan', 'Janmashtami', 'Labor Day', 'India Independence Day'] },
      { title: 'Trending searches', items: ['Spring', 'Office', 'Laptop', 'Background', 'Family', 'Sustainability'] },
      { title: 'Popular categories', items: ['4k videos', 'Lifestyle videos', 'Aerial videos', 'Nature videos', 'Holiday videos', 'Architecture videos'], seeAll: true },
      { title: 'More to discover', items: ['Artist of the month', 'Understanding royalty-free', 'Free video clip of the month', 'iStock Blog'] },
    ],
    goTo: '/search?type=video',
  },
  photos: {
    label: 'Photos',
    columns: [
      { title: 'Curated content', items: ['Curated sets', 'Signature collection', 'Essentials collection', 'Diversity and inclusion sets', 'Raksha Bandhan', 'Janmashtami', 'Labor Day', 'India Independence Day'] },
      { title: 'Trending searches', items: ['Back To School', 'Arrow', 'American Flag', 'Barcode', 'Ai', 'Texture'] },
      { title: 'Popular categories', items: ['Family stock photos', 'Business photos', 'Holiday season images', 'Technology photos', 'Calendar photos', 'Sport photos'], seeAll: true },
      { title: 'More to discover', items: ['Artist of the month', 'Understanding royalty-free', 'Free photo of the week', 'iStock Blog'] },
    ],
    goTo: '/search?type=image',
  },
  illustrations: {
    label: 'Illustrations',
    columns: [
      { title: 'Curated content', items: ['Curated sets', 'Signature collection', 'Essentials collection', 'Raksha Bandhan', 'Janmashtami', 'Labor Day', 'India Independence Day'] },
      { title: 'Trending searches', items: ['William Shakespeare', 'Border'] },
      { title: 'Popular categories', items: ['Template illustrations', 'Icon illustrations', 'Background illustrations', 'Holiday illustrations', 'Landscape illustrations', 'Animal illustrations'], seeAll: true },
      { title: 'More to discover', items: ['Artist of the month', 'Understanding royalty-free', 'Free illustration of the month', 'iStock Blog'] },
    ],
    goTo: '/search?type=illustration',
  },
  vectors: {
    label: 'Vectors',
    single: ['Abstract', 'Backgrounds', 'Icons', 'Patterns', 'Logos'],
    goTo: '/register',
  },
  music: {
    label: 'Music',
    goTo: '/register',
  },
  ai: {
    label: 'AI Generator',
    icon: Sparkles,
    single: ['Overview and pricing', 'Generate new images', 'Modify iStock images', 'AI generator user guide', "What's new", 'FAQ', 'Learn'],
    goTo: null,
  },
  resources: {
    label: 'Resources',
    single: ['Search Trends', 'Top Image Searches', 'Top Video Searches', 'Search Guide', 'Reverse Image Search', 'Reverse Video Search', 'Plugins and apps', 'iStock Blog', 'FAQ'],
    goTo: '/register',
  },
};

const NAV_ORDER = ['video', 'photos', 'illustrations', 'vectors', 'music', 'ai'];

/** Logo mark — stacked "iStock" + "by Getty Images", matching the reference's logo lockup. */
function Logo({ onClick }) {
  return (
    <button type="button" onClick={onClick} className="flex shrink-0 flex-col items-start leading-none">
      <span className="text-fs-xl font-bold italic text-white">iStock</span>
      <span className="mt-0.5 text-[10px] font-medium text-slate-500">by Getty Images</span>
    </button>
  );
}

/** One mega-menu panel — 4-column layout, or a single-column list (AI Generator / Vectors / Resources). Includes the reference's own close (X) button and the small pointer triangle back to the trigger. */
function MegaMenuPanel({ menu, onNavigate, onClose }) {
  return (
    <div className="absolute left-0 top-full z-40 mt-3 animate-scaleIn">
      <div className="absolute -top-1.5 left-6 h-3 w-3 rotate-45 bg-white" />
      <div className={`relative rounded-lg bg-white p-6 text-left shadow-2xl ring-1 ring-black/5 ${menu.single ? 'w-72' : 'w-[820px] max-w-[90vw]'}`}>
        <button type="button" onClick={onClose} aria-label="Close menu" className="absolute right-4 top-4 text-slate-400 hover:text-slate-700">
          <X className="h-4 w-4" />
        </button>

        {menu.single ? (
          <ul className="space-y-2 pr-6">
            {menu.single.map((item) => (
              <li key={item}>
                <button type="button" onClick={onNavigate} className="text-fs-sm text-slate-700 hover:text-teal-600 hover:underline">{item}</button>
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid grid-cols-4 gap-6">
            {menu.columns.map((column) => (
              <div key={column.title}>
                <h6 className="mb-3 border-b border-slate-100 pb-2 text-fs-sm font-semibold text-slate-900">{column.title}</h6>
                <ul className="space-y-2">
                  {column.items.map((item) => (
                    <li key={item}>
                      <button type="button" onClick={onNavigate} className="text-fs-xs text-slate-600 hover:text-teal-600 hover:underline">{item}</button>
                    </li>
                  ))}
                  {column.seeAll && (
                    <li><button type="button" onClick={onNavigate} className="text-fs-xs font-semibold text-teal-600 hover:underline">See all</button></li>
                  )}
                </ul>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Public marketing header — structural clone of the reference header: a flat
 * nav row (Video / Photos / Illustrations / Vectors / Music / AI Generator |
 * Resources) where each item but Music opens its mega menu on HOVER (per
 * "when cursor is upon the mega menu shows up") rather than click, with
 * Pricing / Boards / Sign in on the right. Only Video/Photos/Illustrations
 * route anywhere real (/search) — this marketplace doesn't have
 * vectors/music/AI-generation as actual products yet, so those items are
 * structural for now, per "build the structure, wire up real data later."
 *
 * `dashboardPath` is set when a session is already stored — in that case
 * the "Sign in" button becomes "Go to Dashboard" instead (functional-only
 * change, not part of the visual clone). For a logged-in customer
 * specifically, that button becomes "Profile" and opens the same off-canvas
 * CustomerProfileDrawer used on the authenticated customer pages, instead of
 * navigating away — the hero section's own CTA still navigates to the
 * dashboard as before, this only changes the top-right header button.
 */
export default function LandingHeader({ dashboardPath, role }) {
  const navigate = useNavigate();
  const [openMenu, setOpenMenu] = useState(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const closeTimer = useRef(null);

  const goToApp = () => navigate(dashboardPath || '/register');

  const openWithHover = (key) => {
    if (closeTimer.current) { window.clearTimeout(closeTimer.current); closeTimer.current = null; }
    setOpenMenu(key);
  };
  const closeWithDelay = () => {
    closeTimer.current = window.setTimeout(() => setOpenMenu(null), 150);
  };

  const navigateFrom = (menuKey) => {
    setOpenMenu(null);
    const goTo = MEGA_MENUS[menuKey]?.goTo;
    navigate(goTo || '/register');
  };

  return (
    <header className="sticky top-0 z-40 bg-slate-950">
      <nav className="mx-auto flex max-w-7xl items-center gap-6 px-4 py-3 sm:px-6">
        <Logo onClick={() => navigate('/')} />

        <div className="hidden items-center gap-6 lg:flex">
          {NAV_ORDER.map((key) => {
            const menu = MEGA_MENUS[key];
            const Icon = menu.icon;
            const isActive = openMenu === key;
            const hasMenu = Boolean(menu.single || menu.columns);
            return (
              <div key={key} className="relative" onMouseEnter={() => hasMenu && openWithHover(key)} onMouseLeave={() => hasMenu && closeWithDelay()}>
                <button
                  type="button"
                  onClick={() => (hasMenu ? navigate(menu.goTo || '/register') : navigate(menu.goTo || '/register'))}
                  className={`flex items-center gap-1 text-fs-sm font-medium transition ${isActive ? 'text-teal-400' : 'text-slate-200 hover:text-white'}`}
                >
                  {Icon && <Icon className="h-3.5 w-3.5" />}
                  {menu.label} {hasMenu && <ChevronDown className={`h-3.5 w-3.5 transition-transform ${isActive ? 'rotate-180' : ''}`} />}
                </button>
                {hasMenu && isActive && <MegaMenuPanel menu={menu} onNavigate={() => navigateFrom(key)} onClose={() => setOpenMenu(null)} />}
              </div>
            );
          })}

          <span className="h-4 w-px bg-slate-700" aria-hidden="true" />

          <div className="relative" onMouseEnter={() => openWithHover('resources')} onMouseLeave={closeWithDelay}>
            <button
              type="button"
              onClick={() => navigate(MEGA_MENUS.resources.goTo)}
              className={`flex items-center gap-1 text-fs-sm font-medium transition ${openMenu === 'resources' ? 'text-teal-400' : 'text-slate-200 hover:text-white'}`}
            >
              Resources <ChevronDown className={`h-3.5 w-3.5 transition-transform ${openMenu === 'resources' ? 'rotate-180' : ''}`} />
            </button>
            {openMenu === 'resources' && <MegaMenuPanel menu={MEGA_MENUS.resources} onNavigate={() => navigateFrom('resources')} onClose={() => setOpenMenu(null)} />}
          </div>
        </div>

        <div className="ml-auto flex items-center gap-4">
          <button type="button" onClick={() => navigate('/pricing')} className="hidden text-fs-sm text-slate-300 transition hover:text-white lg:block">Pricing</button>
          <span className="hidden h-4 w-px bg-slate-700 lg:block" aria-hidden="true" />
          <button type="button" onClick={goToApp} className="hidden items-center gap-1.5 text-fs-sm text-slate-300 transition hover:text-white lg:flex">
            <Folder className="h-4 w-4" /> Boards
          </button>

          {dashboardPath && role === 'customer' ? (
            <button type="button" onClick={() => setProfileOpen(true)} className="rounded bg-teal-500 px-4 py-1.5 text-fs-sm font-semibold text-slate-950 transition hover:bg-teal-400">
              Profile
            </button>
          ) : dashboardPath ? (
            <button type="button" onClick={goToApp} className="rounded bg-teal-500 px-4 py-1.5 text-fs-sm font-semibold text-slate-950 transition hover:bg-teal-400">
              Go to Dashboard
            </button>
          ) : (
            <button type="button" onClick={() => navigate('/login')} className="rounded bg-teal-500 px-4 py-1.5 text-fs-sm font-semibold text-slate-950 transition hover:bg-teal-400">
              Sign in
            </button>
          )}
          <button type="button" onClick={() => setMobileOpen((current) => !current)} className="rounded-lg p-2 text-slate-200 hover:bg-white/10 lg:hidden" aria-label="Menu">
            {mobileOpen ? <X className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {mobileOpen && (
        <div className="border-t border-white/10 bg-slate-950 px-4 py-4 lg:hidden">
          <div className="flex flex-col gap-3">
            {NAV_ORDER.map((key) => (
              <button key={key} type="button" onClick={() => navigateFrom(key)} className="text-left text-fs-sm font-medium text-slate-200">{MEGA_MENUS[key].label}</button>
            ))}
            <button type="button" onClick={() => navigateFrom('resources')} className="text-left text-fs-sm font-medium text-slate-200">Resources</button>
            <button type="button" onClick={() => navigate('/pricing')} className="text-left text-fs-sm font-medium text-slate-200">Pricing</button>
            <button type="button" onClick={goToApp} className="text-left text-fs-sm font-medium text-slate-200">Boards</button>
            {!dashboardPath && <button type="button" onClick={() => navigate('/login')} className="text-left text-fs-sm font-medium text-slate-200">Sign in</button>}
          </div>
        </div>
      )}

      {role === 'customer' && (
        <CustomerProfileDrawer open={profileOpen} onClose={() => setProfileOpen(false)} />
      )}
    </header>
  );
}
