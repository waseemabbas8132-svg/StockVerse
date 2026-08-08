import { Suspense, lazy, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PenTool, Shapes } from 'lucide-react';
import api from '../services/api';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import HeroSection from '../components/contributor/HeroSection';
import Toast from '../components/Toast';
import { formatBytes, formatDuration } from '../utils/videoValidation';
import './ContributorDashboard.css';

const ImageUploadModal = lazy(() => import('../components/ImageUploadModal'));
const VideoUploadModal = lazy(() => import('../components/video/VideoUploadModal'));
// recharts (EarningsChart's dependency) is a ~350KB library — isolating it
// behind its own chunk keeps the dashboard's own shell fast to load, with a
// skeleton scoped to just the chart panel instead of a full-page fallback.
const EarningsChart = lazy(() => import('../components/contributor/EarningsChart'));

const STATUS_LABEL = {
  draft: 'Not submitted',
  pending: 'In review',
  submitted: 'Submitted',
};

const EMPTY_VIDEO_STATS = {
  uploaded: 0, pending_review: 0, approved: 0, rejected: 0, processing: 0, storage_bytes: 0,
};

const EMPTY_IMAGE_STATS = {
  uploaded: 0, pending_review: 0, approved: 0, rejected: 0, processing: 0, storage_bytes: 0,
};

const EMPTY_ILLUSTRATION_STATS = {
  uploaded: 0, pending_review: 0, approved: 0, rejected: 0, processing: 0, storage_bytes: 0,
};

const EMPTY_VECTOR_STATS = {
  uploaded: 0, pending_review: 0, approved: 0, rejected: 0, processing: 0, storage_bytes: 0,
};

const EMPTY_EARNINGS = { total: 0, today: 0, this_month: 0, downloads_count: 0 };
const EMPTY_UPLOAD_QUOTA = { daily_limit: 0, daily_used: 0, daily_remaining: 0, weekly_limit: 0, weekly_used: 0, weekly_remaining: 0 };

export default function ContributorDashboard() {
  const [stats, setStats] = useState({ total: 0, draft: 0, pending: 0, submitted: 0 });
  const [imageStats, setImageStats] = useState(EMPTY_IMAGE_STATS);
  const [videoStats, setVideoStats] = useState(EMPTY_VIDEO_STATS);
  const [illustrationStats, setIllustrationStats] = useState(EMPTY_ILLUSTRATION_STATS);
  const [vectorStats, setVectorStats] = useState(EMPTY_VECTOR_STATS);
  const [earnings, setEarnings] = useState(EMPTY_EARNINGS);
  const [monthlyEarnings, setMonthlyEarnings] = useState([]);
  const [recentUploads, setRecentUploads] = useState([]);
  const [uploadQuota, setUploadQuota] = useState(EMPTY_UPLOAD_QUOTA);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState({ visible: false, type: 'success', message: '' });
  const [imageUploadOpen, setImageUploadOpen] = useState(false);
  const [videoUploadOpen, setVideoUploadOpen] = useState(false);
  const navigate = useNavigate();

  const fetchDashboard = async () => {
    setLoading(true);
    try {
      const response = await api.get('/contributor/dashboard');
      setStats(response.data.stats || { total: 0, draft: 0, pending: 0, submitted: 0 });
      setImageStats(response.data.image_stats || EMPTY_IMAGE_STATS);
      setVideoStats(response.data.video_stats || EMPTY_VIDEO_STATS);
      setIllustrationStats(response.data.illustration_stats || EMPTY_ILLUSTRATION_STATS);
      setVectorStats(response.data.vector_stats || EMPTY_VECTOR_STATS);
      setRecentUploads(response.data.recent_uploads || []);
      setEarnings(response.data.earnings || EMPTY_EARNINGS);
      setMonthlyEarnings(response.data.monthly_earnings || []);
      setUploadQuota(response.data.upload_quota || EMPTY_UPLOAD_QUOTA);
    } catch (error) {
      console.error('Failed to load dashboard', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, []);

  const overviewCards = [
    { key: 'total', label: 'Total Uploads', value: stats.total, dot: 'bg-slate-900' },
    { key: 'draft', label: 'Not Submitted', value: stats.draft, dot: 'bg-amber-500' },
    { key: 'pending', label: 'Pending Review', value: stats.pending, dot: 'bg-blue-600' },
    { key: 'submitted', label: 'Submitted', value: stats.submitted, dot: 'bg-emerald-500' },
  ];

  // A contributor who has never uploaded anything has nothing for any of
  // the stats/chart/recent-uploads/earnings sections to show — instead of
  // a dashboard full of empty zeros, show just the two upload actions
  // (no "Go to Portfolio" either, since the portfolio is empty too) until
  // their first upload exists.
  const isNewContributor = !loading && stats.total === 0;

  const notifications = [];
  if (stats.pending > 0) {
    notifications.push(`${stats.pending} image${stats.pending === 1 ? '' : 's'} pending review.`);
  }
  if (stats.draft > 0) {
    notifications.push(`${stats.draft} image${stats.draft === 1 ? '' : 's'} still need details before submitting.`);
  }
  if (!loading && notifications.length === 0) {
    notifications.push("You're all caught up — no pending actions.");
  }

  return (
    <div className="contributor-dashboard">
      <div className="page-shell">
        <ContributorSidebar onPanelSelect={() => {}} onPortfolioClick={() => navigate('/contributor/portfolio')} />

        <div className="main-content">
          <ContributorHeader onUploadClick={() => setImageUploadOpen(true)} onProfileClick={() => {}} />

          <main className="content-area">
            <HeroSection />

            <div className="mb-8">
              <h1 className="text-3xl font-bold text-slate-900">Welcome back</h1>
              <p className="mt-1 text-slate-500">
                {isNewContributor ? 'Upload your first file to get started.' : "Here's what's happening with your portfolio."}
              </p>
            </div>

            {isNewContributor ? null : (
            <>
            <div className="mb-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-semibold text-slate-900">Recent Uploads</h2>
                  <button
                    type="button"
                    onClick={() => navigate('/contributor/portfolio')}
                    className="text-sm font-semibold text-blue-600 transition hover:text-blue-700"
                  >
                    View all
                  </button>
                </div>

                {loading ? (
                  <p className="text-sm text-slate-400">Loading…</p>
                ) : recentUploads.length === 0 ? (
                  <p className="text-sm text-slate-400">No uploads yet — upload your first image to get started.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                    {recentUploads.map((upload) => (
                      <button
                        key={upload.id}
                        type="button"
                        onClick={() => navigate('/contributor/portfolio')}
                        className="relative overflow-hidden rounded-xl border border-slate-100 text-left transition hover:border-slate-300"
                      >
                        <img
                          src={upload.thumbnail_url || upload.image_url}
                          alt={upload.filename}
                          className="h-28 w-full object-cover"
                        />
                        {upload.content_type === 'video' && (
                          <span className="absolute right-2 top-2 rounded-md bg-slate-900/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            {upload.duration != null ? formatDuration(upload.duration) : 'VIDEO'}
                          </span>
                        )}
                        <div className="p-2">
                          <p className="truncate text-xs font-medium text-slate-700" title={upload.filename}>
                            {upload.filename}
                          </p>
                          <p className="text-[11px] text-slate-400">{STATUS_LABEL[upload.status] || upload.status}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-6">
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="mb-1 text-lg font-semibold text-slate-900">Earnings</h2>
                  <p className="text-3xl font-bold text-slate-900">Rs. {earnings.total.toLocaleString()}</p>
                  <div className="mt-2 flex gap-2">
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                      Rs. {(earnings.today ?? 0).toLocaleString()} today
                    </span>
                    <span className="rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                      Rs. {earnings.this_month.toLocaleString()} this month
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-400">
                    {earnings.downloads_count} paid download{earnings.downloads_count === 1 ? '' : 's'} total
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/contributor/earnings')}
                    className="mt-3 text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    View earnings summary →
                  </button>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <h2 className="mb-3 text-lg font-semibold text-slate-900">Notifications</h2>
                  <ul className="space-y-2">
                    {loading ? (
                      <li className="text-sm text-slate-400">Loading…</li>
                    ) : (
                      notifications.map((note) => (
                        <li key={note} className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                          {note}
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </div>
            </div>

            {!loading && (uploadQuota.daily_remaining === 0 || uploadQuota.weekly_remaining === 0) && (
              <div className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 ring-1 ring-inset ring-amber-200">
                You've reached your {uploadQuota.daily_remaining === 0 ? 'daily' : 'weekly'} upload limit
                ({uploadQuota.daily_remaining === 0 ? uploadQuota.daily_limit : uploadQuota.weekly_limit} files). New uploads will be blocked until it resets.
              </div>
            )}

            <p className="mb-6 text-xs text-slate-400">
              Uploads today: <span className="font-semibold text-slate-600">{uploadQuota.daily_used}/{uploadQuota.daily_limit}</span>
              {' · '}
              This week: <span className="font-semibold text-slate-600">{uploadQuota.weekly_used}/{uploadQuota.weekly_limit}</span>
            </p>

            <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
              {overviewCards.map((card) => (
                <div key={card.key} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <span className={`mb-3 inline-block h-2 w-2 rounded-full ${card.dot}`} />
                  <p className="text-2xl font-bold text-slate-900">{loading ? '—' : card.value}</p>
                  <p className="mt-1 text-sm text-slate-500">{card.label}</p>
                </div>
              ))}
            </div>

            <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-600/10 text-violet-600">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                    <path fillRule="evenodd" d="M1.5 6a2.25 2.25 0 012.25-2.25h16.5A2.25 2.25 0 0122.5 6v12a2.25 2.25 0 01-2.25 2.25H3.75A2.25 2.25 0 011.5 18V6zM3 16.06V18c0 .414.336.75.75.75H20.25A.75.75 0 0021 18v-1.94l-2.69-2.689a1.5 1.5 0 00-2.12 0l-.88.879.97.97a.75.75 0 11-1.06 1.06l-5.16-5.159a1.5 1.5 0 00-2.12 0L3 16.061zm10.125-7.81a1.125 1.125 0 112.25 0 1.125 1.125 0 01-2.25 0z" clipRule="evenodd" />
                  </svg>
                </span>
                <h2 className="text-lg font-semibold text-slate-900">Image Statistics</h2>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: 'Images Uploaded', value: imageStats.uploaded, tone: 'text-slate-900' },
                  { label: 'Pending Review', value: imageStats.pending_review, tone: 'text-amber-600' },
                  { label: 'Approved', value: imageStats.approved, tone: 'text-emerald-600' },
                  { label: 'Rejected', value: imageStats.rejected, tone: 'text-rose-600' },
                  { label: 'Processing', value: imageStats.processing, tone: 'text-blue-600' },
                  { label: 'Storage Used', value: formatBytes(imageStats.storage_bytes), tone: 'text-slate-900' },
                ].map((card) => (
                  <div key={card.label} className="rounded-xl bg-slate-50 px-4 py-3">
                    <p className={`text-xl font-bold ${card.tone}`}>{loading ? '—' : card.value}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{card.label}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-600/10 text-blue-600">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4">
                    <path d="M4.5 4.5a3 3 0 00-3 3v9a3 3 0 003 3h8.25a3 3 0 003-3v-9a3 3 0 00-3-3H4.5zM19.94 18.75l-2.69-2.69V7.94l2.69-2.69c.944-.945 2.56-.276 2.56 1.06v11.38c0 1.336-1.616 2.005-2.56 1.06z" />
                  </svg>
                </span>
                <h2 className="text-lg font-semibold text-slate-900">Video Statistics</h2>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: 'Videos Uploaded', value: videoStats.uploaded, tone: 'text-slate-900' },
                  { label: 'Pending Review', value: videoStats.pending_review, tone: 'text-amber-600' },
                  { label: 'Approved', value: videoStats.approved, tone: 'text-emerald-600' },
                  { label: 'Rejected', value: videoStats.rejected, tone: 'text-rose-600' },
                  { label: 'Processing', value: videoStats.processing, tone: 'text-blue-600' },
                  { label: 'Storage Used', value: formatBytes(videoStats.storage_bytes), tone: 'text-slate-900' },
                ].map((card) => (
                  <div key={card.label} className="rounded-xl bg-slate-50 px-4 py-3">
                    <p className={`text-xl font-bold ${card.tone}`}>{loading ? '—' : card.value}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{card.label}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-600/10 text-amber-600">
                  <Shapes className="h-4 w-4" />
                </span>
                <h2 className="text-lg font-semibold text-slate-900">Illustration Statistics</h2>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: 'Illustrations Uploaded', value: illustrationStats.uploaded, tone: 'text-slate-900' },
                  { label: 'Pending Review', value: illustrationStats.pending_review, tone: 'text-amber-600' },
                  { label: 'Approved', value: illustrationStats.approved, tone: 'text-emerald-600' },
                  { label: 'Rejected', value: illustrationStats.rejected, tone: 'text-rose-600' },
                  { label: 'Processing', value: illustrationStats.processing, tone: 'text-blue-600' },
                  { label: 'Storage Used', value: formatBytes(illustrationStats.storage_bytes), tone: 'text-slate-900' },
                ].map((card) => (
                  <div key={card.label} className="rounded-xl bg-slate-50 px-4 py-3">
                    <p className={`text-xl font-bold ${card.tone}`}>{loading ? '—' : card.value}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{card.label}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-600/10 text-teal-600">
                  <PenTool className="h-4 w-4" />
                </span>
                <h2 className="text-lg font-semibold text-slate-900">Vector Statistics</h2>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: 'Vectors Uploaded', value: vectorStats.uploaded, tone: 'text-slate-900' },
                  { label: 'Pending Review', value: vectorStats.pending_review, tone: 'text-amber-600' },
                  { label: 'Approved', value: vectorStats.approved, tone: 'text-emerald-600' },
                  { label: 'Rejected', value: vectorStats.rejected, tone: 'text-rose-600' },
                  { label: 'Processing', value: vectorStats.processing, tone: 'text-blue-600' },
                  { label: 'Storage Used', value: formatBytes(vectorStats.storage_bytes), tone: 'text-slate-900' },
                ].map((card) => (
                  <div key={card.label} className="rounded-xl bg-slate-50 px-4 py-3">
                    <p className={`text-xl font-bold ${card.tone}`}>{loading ? '—' : card.value}</p>
                    <p className="mt-0.5 text-xs text-slate-500">{card.label}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mb-8">
              <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white" />}>
                <EarningsChart data={monthlyEarnings} loading={loading} />
              </Suspense>
            </div>

            </>
            )}
          </main>

          <ContributorFooter />
        </div>
      </div>

      <Suspense fallback={null}>
        {imageUploadOpen && (
          <ImageUploadModal
            open={imageUploadOpen}
            onClose={() => setImageUploadOpen(false)}
            onUploaded={async () => {
              setToast({ visible: true, type: 'success', message: 'Image uploaded — add details and click Submit to start AI review.' });
              await fetchDashboard();
            }}
          />
        )}
        {videoUploadOpen && (
          <VideoUploadModal
            open={videoUploadOpen}
            onClose={() => setVideoUploadOpen(false)}
            onUploaded={async () => {
              setToast({ visible: true, type: 'success', message: 'Video uploaded — add details and click Submit to start processing & AI review.' });
              await fetchDashboard();
            }}
          />
        )}
      </Suspense>

      <Toast
        type={toast.type}
        message={toast.message}
        visible={toast.visible}
        onClose={() => setToast((current) => ({ ...current, visible: false }))}
      />
    </div>
  );
}
