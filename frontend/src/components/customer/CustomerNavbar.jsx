import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, Heart, Rocket, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import NotificationBell from '../NotificationBell';

/**
 * "Images ▾" / "Videos ▾" nav item — a content-type filter with the shared
 * category list nested inside its dropdown, Shutterstock-style. Selecting
 * "All {label}" filters by type only; selecting a category filters by both.
 */
function NavTypeDropdown({ label, type, categoryList, activeType, activeCategory, onSelectType }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const isActive = activeType === type;

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (event) => {
      if (ref.current && !ref.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={`flex shrink-0 items-center gap-1 text-[15px] font-medium transition-colors ${
          isActive ? 'text-white' : 'text-slate-300 hover:text-white'
        }`}
      >
        {label}
        <ChevronDown className={`h-3.5 w-3.5 opacity-70 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-1/2 top-full z-40 mt-3 w-56 -translate-x-1/2 rounded-2xl bg-white p-2 text-left shadow-2xl ring-1 ring-black/5">
          <button
            type="button"
            onClick={() => { onSelectType(type, ''); setOpen(false); }}
            className={`block w-full rounded-lg px-3 py-2 text-sm font-semibold transition ${
              isActive && !activeCategory ? 'bg-slate-100 text-slate-900' : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            All {label}
          </button>
          <div className="my-1.5 border-t border-slate-100" />
          {categoryList.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => { onSelectType(type, item); setOpen(false); }}
              className={`block w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                isActive && activeCategory === item ? 'bg-slate-100 font-semibold text-slate-900' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Dark, Shutterstock-style top navbar shared by every customer-facing page
 * that has one (currently the marketplace dashboard and Favorites) — same
 * chrome (logo, CTA, orders/favorites/notifications/profile) everywhere,
 * with the search bar and content-type nav row only shown where the caller
 * passes them in (the marketplace needs both, Favorites needs neither).
 */
export default function CustomerNavbar({ search, categories, onOpenProfile }) {
  const { user } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="sticky top-0 z-30 bg-slate-950">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => navigate('/customer/dashboard')}
          className="hidden shrink-0 items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-xs font-semibold text-white transition hover:border-white/40 hover:bg-white/5 sm:flex"
        >
          <Rocket className="h-3.5 w-3.5" />
          Get Unlimited Downloads
        </button>

        <button
          type="button"
          onClick={() => navigate('/customer/dashboard')}
          className="flex shrink-0 items-center gap-1.5 sm:mx-auto"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-sm font-black text-white shadow-sm">
            n
          </span>
          <span className="text-xl font-black tracking-tight text-white">
            nexora<span className="text-rose-500">.</span>
          </span>
        </button>

        {search && (
          <form
            className="order-last w-full sm:order-none sm:w-auto sm:max-w-xs sm:flex-1"
            onSubmit={search.onSubmit}
          >
            <div className="relative">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search.value}
                onChange={search.onChange}
                placeholder="Search photos, videos, keywords…"
                className="w-full rounded-full border border-white/10 bg-white/5 py-2.5 pl-11 pr-4 text-sm text-white shadow-sm outline-none transition placeholder:text-slate-400 focus:border-rose-400 focus:bg-white/10 focus:ring-4 focus:ring-rose-500/10"
                aria-label="Search images"
              />
            </div>
          </form>
        )}

        <div className="ml-auto flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigate('/customer/orders')}
            className="hidden rounded-full border border-white/15 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-white/30 hover:bg-white/5 lg:block"
          >
            My Orders
          </button>
          <button
            type="button"
            onClick={() => navigate('/customer/favorites')}
            aria-label="Favorites"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 text-slate-300 transition hover:border-rose-400/50 hover:bg-rose-500/10 hover:text-rose-400"
          >
            <Heart className="h-4 w-4" />
          </button>
          <NotificationBell dark />
          <span className="hidden text-sm text-slate-300 xl:block">
            Hi, <span className="font-semibold text-white">{user?.name?.split(' ')[0]}</span>
          </span>
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open profile"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-amber-500 text-sm font-bold text-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
          >
            {user?.name?.charAt(0).toUpperCase() || 'U'}
          </button>
        </div>
      </div>

      {categories && (
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-7xl items-center justify-center gap-8 px-4 py-3.5 sm:px-6">
            <button
              type="button"
              onClick={categories.onSelectAll}
              className={`shrink-0 text-[15px] font-medium transition-colors ${
                !categories.activeType ? 'text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              All
            </button>
            <NavTypeDropdown
              label="Images"
              type="image"
              categoryList={categories.list}
              activeType={categories.activeType}
              activeCategory={categories.activeCategory}
              onSelectType={categories.onSelectType}
            />
            <NavTypeDropdown
              label="Videos"
              type="video"
              categoryList={categories.list}
              activeType={categories.activeType}
              activeCategory={categories.activeCategory}
              onSelectType={categories.onSelectType}
            />
          </div>
        </div>
      )}
    </header>
  );
}
