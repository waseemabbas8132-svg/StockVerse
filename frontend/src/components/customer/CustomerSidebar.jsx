import { Link, useLocation } from 'react-router-dom';
import { Download, Heart, HelpCircle, Home, ShoppingBag } from 'lucide-react';

const NAV_ITEMS = [
  { to: '/customer/dashboard', label: 'Home', icon: Home, match: (path) => path === '/customer/dashboard' },
  { to: '/customer/favorites', label: 'Favorites', icon: Heart, match: (path) => path.startsWith('/customer/favorites') },
  { to: '/customer/downloads', label: 'Downloads', icon: Download, match: (path) => path.startsWith('/customer/downloads') },
  { to: '/customer/orders', label: 'Orders', icon: ShoppingBag, match: (path) => path.startsWith('/customer/orders') },
];

/**
 * Slim fixed-left icon rail (Shutterstock-style global nav), scoped to the
 * features nexora actually has — no AI Generate/Editor/Catalog/Create, those
 * are Shutterstock-specific tools this marketplace doesn't offer.
 */
export default function CustomerSidebar() {
  const location = useLocation();

  return (
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[76px] flex-col items-center border-r border-slate-200 bg-white py-4 md:flex">
      <Link to="/customer/dashboard" className="mb-6 flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-amber-500 text-sm font-black text-white shadow-sm">
        n
      </Link>

      <nav className="flex flex-1 flex-col items-center gap-1.5">
        {NAV_ITEMS.map(({ to, label, icon: Icon, match }) => {
          const active = match(location.pathname);
          return (
            <Link
              key={to}
              to={to}
              className={`flex w-16 flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-semibold transition ${
                active ? 'bg-rose-50 text-rose-600' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 2} />
              {label}
            </Link>
          );
        })}
      </nav>

      <a
        href="mailto:support@nexora.com"
        className="flex w-16 flex-col items-center gap-1 rounded-xl py-2.5 text-[11px] font-semibold text-slate-500 transition hover:bg-slate-50 hover:text-slate-800"
      >
        <HelpCircle className="h-5 w-5" />
        Help
      </a>
    </aside>
  );
}
