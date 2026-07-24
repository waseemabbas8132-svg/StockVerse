import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { X, MessageSquareHeart, BookOpen } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import ProfileHeader from './ProfileHeader';
import ProfileMenu from './ProfileMenu';
import ProfileStats from './ProfileStats';
import ProfileFooter from './ProfileFooter';

const EMPTY_STATS = {
  total: 0, published: 0, reviewing: 0, rejected: 0, draft: 0, today: 0, approvalRate: 0,
};

function computeStats(images) {
  const today = new Date().toDateString();
  const byStatus = (key) => images.filter(
    (image) => (image.review_status || 'draft').toLowerCase() === key
  ).length;

  const published = byStatus('published') + byStatus('approved');
  const rejected = byStatus('rejected');
  const decided = published + rejected;

  return {
    total: images.length,
    published,
    reviewing: byStatus('reviewing') + byStatus('submitted'),
    rejected,
    draft: byStatus('draft'),
    today: images.filter((image) => {
      const created = new Date(image.created_at || image.uploaded_at);
      return !Number.isNaN(created.getTime()) && created.toDateString() === today;
    }).length,
    approvalRate: decided === 0 ? 100 : Math.round((published / decided) * 100),
  };
}

function WelcomeCard() {
  return (
    <div className="mx-6 mb-2 rounded-2xl bg-gradient-to-br from-blue-600 to-blue-700 p-5 text-white shadow-lg shadow-blue-600/20">
      <h3 className="text-sm font-bold">Welcome to Nexora Contributor.</h3>
      <p className="mt-1 text-xs leading-relaxed text-blue-100">
        Thank you for contributing to our marketplace.
      </p>
      <div className="mt-4 flex gap-2">
        <motion.button
          type="button"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-blue-700"
        >
          <MessageSquareHeart className="h-3.5 w-3.5" />
          Give Feedback
        </motion.button>
        <motion.button
          type="button"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          className="flex items-center gap-1.5 rounded-full border border-white/40 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/10"
        >
          <BookOpen className="h-3.5 w-3.5" />
          Learn More
        </motion.button>
      </div>
    </div>
  );
}

export default function ProfileDrawer({ open, onClose }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [images, setImages] = useState([]);
  const [loadingStats, setLoadingStats] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [levelName, setLevelName] = useState(null);

  // ESC closes the drawer.
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Load stats each time the drawer opens.
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;

    (async () => {
      setLoadingStats(true);
      try {
        const response = await api.get('/contributor/images');
        const payload = response.data;
        if (!cancelled) setImages(Array.isArray(payload) ? payload : payload.uploads || []);
      } catch {
        if (!cancelled) setImages([]);
      } finally {
        if (!cancelled) setLoadingStats(false);
      }
    })();

    return () => { cancelled = true; };
  }, [open]);

  // Real, admin-configurable level (ContributorLevelService) — never derived
  // client-side from upload counts, so it always matches the Levels page
  // and the customer-facing contributor profile.
  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;

    api.get('/contributor/level')
      .then((response) => { if (!cancelled) setLevelName(response.data.current_level?.name || null); })
      .catch(() => { if (!cancelled) setLevelName(null); });

    return () => { cancelled = true; };
  }, [open]);

  const stats = useMemo(() => (images.length ? computeStats(images) : EMPTY_STATS), [images]);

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
            key="profile-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm"
            aria-hidden="true"
          />

          <motion.aside
            key="profile-drawer"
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
              <ProfileHeader user={user} levelName={levelName} />
              <WelcomeCard />
              <ProfileMenu onNavigate={handleNavigate} />
              <ProfileStats stats={stats} loading={loadingStats} />
            </div>

            <ProfileFooter onLogout={handleLogout} loggingOut={loggingOut} />
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
