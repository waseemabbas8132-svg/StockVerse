import { memo, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { BadgeCheck, ChevronRight, Gift, Heart, Home, ShoppingBag, X } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ProfileFooter from '../profile/ProfileFooter';

const memberSince = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '—' : date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
};

const MENU_ITEMS = [
  { label: 'Browse marketplace', icon: Home, to: '/customer/dashboard' },
  { label: 'Favorites', icon: Heart, to: '/customer/favorites' },
  { label: 'My orders', icon: ShoppingBag, to: '/customer/orders' },
];

function CustomerProfileHeader({ user }) {
  const verified = Boolean(user?.email_verified_at);

  return (
    <div className="flex flex-col items-center px-6 pb-6 text-center">
      <div className="relative flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-rose-500 to-amber-500 text-3xl font-bold text-white ring-4 ring-slate-100">
        {user?.name?.charAt(0).toUpperCase() || 'U'}
        {verified && (
          <span className="absolute -bottom-1 -right-1 rounded-full bg-white p-0.5" title="Verified account">
            <BadgeCheck className="h-6 w-6 fill-rose-500 text-white" />
          </span>
        )}
      </div>

      <h2 className="mt-3 text-lg font-bold text-slate-900">{user?.name || 'Customer'}</h2>
      <p className="text-xs text-slate-400">Customer ID: #{user?.id ?? '—'}</p>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
        <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-medium text-slate-600">
          Member since {memberSince(user?.created_at)}
        </span>
        {verified && (
          <span className="rounded-full bg-rose-50 px-3 py-1 text-[11px] font-semibold text-rose-700 ring-1 ring-inset ring-rose-200">
            Verified
          </span>
        )}
      </div>
    </div>
  );
}

function CustomerProfileMenu({ onNavigate }) {
  return (
    <nav className="px-3 py-2">
      <h3 className="mb-1 px-3 text-xs font-bold uppercase tracking-wide text-slate-400">Account</h3>
      {MENU_ITEMS.map(({ label, icon: Icon, to }) => (
        <motion.button
          key={label}
          type="button"
          whileHover={{ x: 4 }}
          transition={{ duration: 0.15 }}
          onClick={() => onNavigate(to)}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900"
        >
          <Icon className="h-[18px] w-[18px] text-slate-400" />
          <span className="flex-1">{label}</span>
          <ChevronRight className="h-4 w-4 text-slate-300" />
        </motion.button>
      ))}
    </nav>
  );
}

function CustomerProfileStats({ stats, loading }) {
  return (
    <div className="px-6 py-5">
      <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">Quick Stats</h3>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-slate-50 p-3 text-center">
          <p className="text-lg font-bold text-slate-900">{loading ? '…' : stats.totalOrders}</p>
          <p className="text-[10px] font-medium leading-tight text-slate-500">Total Orders</p>
        </div>
        <div className="rounded-xl bg-emerald-50 p-3 text-center">
          <p className="text-lg font-bold text-emerald-700">{loading ? '…' : stats.freeRemaining}</p>
          <p className="text-[10px] font-medium leading-tight text-emerald-600">Free Downloads Left</p>
        </div>
      </div>
    </div>
  );
}

function FreeQuotaCard({ stats, loading }) {
  if (loading || (stats.freeImages === 0 && stats.freeVideos === 0)) return null;
  return (
    <div className="mx-6 mb-2 flex items-center gap-3 rounded-2xl bg-gradient-to-br from-rose-500 to-amber-500 p-5 text-white shadow-lg shadow-rose-500/20">
      <Gift className="h-8 w-8 shrink-0" />
      <div>
        <h3 className="text-sm font-bold">You still have free downloads</h3>
        <p className="mt-1 text-xs leading-relaxed text-rose-50">
          {stats.freeImages} image{stats.freeImages === 1 ? '' : 's'} and {stats.freeVideos} video{stats.freeVideos === 1 ? '' : 's'} left — no purchase needed.
        </p>
      </div>
    </div>
  );
}

function CustomerProfileDrawer({ open, onClose }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState({ totalOrders: 0, freeRemaining: 0, freeImages: 0, freeVideos: 0 });
  const [loadingStats, setLoadingStats] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;

    (async () => {
      setLoadingStats(true);
      try {
        const [ordersRes, quotaRes] = await Promise.all([
          api.get('/customer/orders'),
          api.get('/customer/free-quota'),
        ]);
        if (cancelled) return;
        const imagesLeft = quotaRes.data.images_remaining ?? 0;
        const videosLeft = quotaRes.data.videos_remaining ?? 0;
        setStats({
          totalOrders: ordersRes.data.meta?.total ?? ordersRes.data.data?.length ?? 0,
          freeRemaining: imagesLeft + videosLeft,
          freeImages: imagesLeft,
          freeVideos: videosLeft,
        });
      } catch {
        if (!cancelled) setStats({ totalOrders: 0, freeRemaining: 0, freeImages: 0, freeVideos: 0 });
      } finally {
        if (!cancelled) setLoadingStats(false);
      }
    })();

    return () => { cancelled = true; };
  }, [open]);

  const handleNavigate = (to) => {
    onClose();
    if (to) navigate(to);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      onClose();
      navigate('/login');
    } catch (error) {
      console.error('Logout failed', error);
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="customer-profile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm"
            aria-hidden="true"
          />

          <motion.aside
            key="customer-profile-drawer"
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.3, ease: 'easeInOut' }}
            className="fixed inset-y-0 right-0 z-50 flex h-screen w-full flex-col overflow-hidden bg-white shadow-2xl shadow-slate-900/30 sm:w-[380px] sm:rounded-l-3xl lg:w-[420px]"
            role="dialog"
            aria-modal="true"
            aria-label="Profile"
          >
            <div className="flex justify-end p-4 pb-0">
              <motion.button
                type="button"
                whileHover={{ rotate: 90 }}
                transition={{ duration: 0.2 }}
                onClick={onClose}
                aria-label="Close profile"
                className="flex h-9 w-9 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </motion.button>
            </div>

            <div className="flex-1 overflow-y-auto">
              <CustomerProfileHeader user={user} />
              <FreeQuotaCard stats={stats} loading={loadingStats} />
              <CustomerProfileMenu onNavigate={handleNavigate} />
              <CustomerProfileStats stats={stats} loading={loadingStats} />
            </div>

            <ProfileFooter onLogout={handleLogout} loggingOut={loggingOut} />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export default memo(CustomerProfileDrawer);
