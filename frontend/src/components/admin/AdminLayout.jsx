import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Award, Bell, Download, FolderTree, Image, LayoutDashboard, Layers, LogOut, Menu, Receipt, ShieldCheck, Users, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import AdminAlertBell from '../AdminAlertBell';

const NAV_ITEMS = [
  { to: '/admin/dashboard', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/content', label: 'Content Moderation', icon: ShieldCheck },
  { to: '/admin/users', label: 'Manage Users', icon: Users },
  { to: '/admin/plans', label: 'Subscription Plans', icon: Layers },
  { to: '/admin/contributor-levels', label: 'Contributor Levels', icon: Award },
  { to: '/admin/categories', label: 'Categories', icon: FolderTree },
  { to: '/admin/dashboard-posts', label: 'Dashboard Posts', icon: Image },
  { to: '/admin/notifications', label: 'Notifications', icon: Bell },
  { to: '/admin/orders', label: 'Orders', icon: Receipt },
  { to: '/admin/downloads', label: 'Downloads', icon: Download },
];

function NavItems({ onNavigate }) {
  return (
    <nav className="flex-1 space-y-1 px-3 py-2">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
            isActive ? 'bg-blue-600 text-white shadow-sm shadow-blue-900/30' : 'text-slate-400 hover:bg-slate-800/70 hover:text-white'
          }`}
        >
          <item.icon className="h-4 w-4 shrink-0" />
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

/**
 * Shared shell for every admin screen: persistent sidebar nav (desktop) /
 * slide-in drawer (mobile), a top bar carrying the page title + alert bell,
 * and a consistent content container — replaces each page's own ad-hoc
 * "back to dashboard" header with one cohesive, professional layout.
 */
export default function AdminLayout({ title, subtitle, actions, children }) {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col bg-slate-900 lg:flex">
        <div className="flex items-center gap-2 px-6 py-6">
          <span className="text-xl font-black tracking-tight text-white">
            nexora<span className="text-blue-500">.</span>
          </span>
          <span className="rounded-full bg-blue-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-blue-400">
            Admin
          </span>
        </div>
        <NavItems />
        <div className="border-t border-slate-800/80 p-3">
          <button
            type="button"
            onClick={handleLogout}
            className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-400 transition hover:bg-slate-800/70 hover:text-white"
          >
            <LogOut className="h-4 w-4" /> Logout
          </button>
        </div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setMobileOpen(false)} />
          <aside className="relative flex h-full w-64 flex-col bg-slate-900 shadow-2xl animate-scaleIn">
            <div className="flex items-center justify-between px-6 py-6">
              <span className="text-xl font-black tracking-tight text-white">
                nexora<span className="text-blue-500">.</span>
              </span>
              <button type="button" onClick={() => setMobileOpen(false)} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <NavItems onNavigate={() => setMobileOpen(false)} />
            <div className="border-t border-slate-800/80 p-3">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold text-slate-400 transition hover:bg-slate-800/70 hover:text-white"
              >
                <LogOut className="h-4 w-4" /> Logout
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200 bg-white/85 px-4 py-4 backdrop-blur sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-slate-900">{title}</h1>
              {subtitle && <p className="truncate text-xs text-slate-400">{subtitle}</p>}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-3">
            {actions}
            <AdminAlertBell />
          </div>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">{children}</main>

        <footer className="border-t border-slate-200 bg-white px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-center justify-between gap-2 text-xs text-slate-400 sm:flex-row">
            <p>© {new Date().getFullYear()} nexora. Admin Console.</p>
            <p className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              All systems operational
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
