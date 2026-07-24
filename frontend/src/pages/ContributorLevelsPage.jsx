import { useEffect, useState } from 'react';
import { Award, Download, TrendingUp } from 'lucide-react';
import api from '../services/api';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import LevelWelcomeModal from '../components/contributor/LevelWelcomeModal';
import './ContributorDashboard.css';

const EMPTY = { paid_downloads: 0, current_level: null, next_level: null, downloads_to_next_level: null, all_levels: [], show_welcome_popup: false };

/**
 * Contributor gamification tiers (Silver/Gold/Platinum/...) behind the
 * sidebar's Insights panel — level is resolved server-side from the
 * contributor's paid-download count against admin-configurable thresholds
 * (see AdminLevelsPage.jsx for where an admin edits those), never stored,
 * so it's always accurate the moment it's requested.
 */
export default function ContributorLevelsPage() {
  const [data, setData] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [showWelcome, setShowWelcome] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api.get('/contributor/level')
      .then((response) => {
        if (cancelled) return;
        setData(response.data);
        setShowWelcome(Boolean(response.data.show_welcome_popup));
      })
      .catch((error) => console.error('Failed to load contributor level', error))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const dismissWelcome = () => {
    setShowWelcome(false);
    api.post('/contributor/level/welcome-seen').catch(() => {});
  };

  const progressPercent = data.next_level
    ? Math.min(100, Math.round(
      ((data.paid_downloads - data.current_level.min_paid_downloads)
        / (data.next_level.min_paid_downloads - data.current_level.min_paid_downloads)) * 100,
    ))
    : 100;

  return (
    <div className="contributor-dashboard">
      <div className="page-shell">
        <ContributorSidebar />

        <div className="main-content">
          <ContributorHeader />

          <main className="content-area">
            <h1 className="text-2xl font-bold text-slate-900">Levels</h1>
            <p className="mt-1 text-sm text-slate-500">Your level is based on how many times your content has been paid-downloaded.</p>

            {!loading && (
              <>
                {/* Current level card */}
                <div className="mt-6 flex flex-wrap items-center gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-slate-800 to-slate-600 text-white">
                    <Award className="h-10 w-10" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                      Level {data.current_level?.level_number}
                    </p>
                    <h2 className="text-2xl font-black text-slate-900">{data.current_level?.name}</h2>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
                      <Download className="h-4 w-4" /> {data.paid_downloads} paid download{data.paid_downloads === 1 ? '' : 's'}
                    </p>
                  </div>

                  {data.next_level && (
                    <div className="w-full sm:w-72">
                      <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                        <span>{data.current_level?.name}</span>
                        <span>{data.next_level.name}</span>
                      </div>
                      <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div className="h-full rounded-full bg-slate-900 transition-all" style={{ width: `${progressPercent}%` }} />
                      </div>
                      <p className="mt-1.5 text-xs text-slate-500">
                        {data.downloads_to_next_level} more download{data.downloads_to_next_level === 1 ? '' : 's'} to reach {data.next_level.name}
                      </p>
                    </div>
                  )}
                </div>

                {/* All levels */}
                <div className="mt-8">
                  <h3 className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wide text-slate-500">
                    <TrendingUp className="h-4 w-4" /> All levels
                  </h3>
                  <div className="mt-3 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                    {data.all_levels.map((level) => {
                      const isCurrent = level.id === data.current_level?.id;
                      const reached = data.paid_downloads >= level.min_paid_downloads;
                      return (
                        <div
                          key={level.id}
                          className={`flex items-center justify-between gap-4 border-b border-slate-100 px-5 py-4 last:border-b-0 ${isCurrent ? 'bg-slate-50' : ''}`}
                        >
                          <div className="flex items-center gap-3">
                            <span className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold ${
                              reached ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-400'
                            }`}
                            >
                              {level.level_number}
                            </span>
                            <div>
                              <p className="text-sm font-bold text-slate-900">
                                {level.name}
                                {isCurrent && <span className="ml-2 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">Current</span>}
                              </p>
                              <p className="text-xs text-slate-500">{level.min_paid_downloads} paid downloads and up</p>
                            </div>
                          </div>
                          {reached && <span className="text-xs font-semibold text-emerald-600">Reached</span>}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </main>

          <ContributorFooter />
        </div>
      </div>

      {showWelcome && data.current_level && (
        <LevelWelcomeModal level={data.current_level} onClose={dismissWelcome} />
      )}
    </div>
  );
}
