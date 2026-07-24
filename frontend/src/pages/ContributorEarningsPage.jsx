import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Download } from 'lucide-react';
import api from '../services/api';
import ContributorFooter from '../components/ContributorFooter';
import ContributorHeader from '../components/ContributorHeader';
import ContributorSidebar from '../components/ContributorSidebar';
import DayEarningsModal from '../components/contributor/DayEarningsModal';
import './ContributorDashboard.css';

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const TABS = ['By month', 'By product', 'Adjustments'];

const EMPTY_SUMMARY = { total_earned: 0, today: 0, this_month: 0, downloads_count: 0 };
const EMPTY_TOTALS = { total_downloads: 0, total_earnings: 0, image_earnings: 0, video_earnings: 0, image_downloads: 0, video_downloads: 0 };

const money = (value) => `Rs. ${Number(value || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const dash = (value) => (value ? money(value) : '-');
// "YYYY-MM-DD" -> "MM/DD/YYYY" without going through Date() timezone shifting.
const formatDate = (isoDate) => { const [y, m, d] = isoDate.split('-'); return `${m}/${d}/${y}`; };

/**
 * "Earnings summary" — behind the sidebar's Earnings panel. Structured like
 * Shutterstock's own page: an all-time stat strip up top, then one selected
 * month's earnings broken down day by day. We only ever pay one flat
 * per-download rate (no subscription/on-demand/enhanced license tiers), so
 * those columns render "-" honestly rather than fabricate a split we don't
 * track — real earnings land under "Single & other" (images) / "Cart sales"
 * (videos), the closest real equivalents to a flat per-download payout.
 */
export default function ContributorEarningsPage() {
  const now = useMemo(() => new Date(), []);
  const [tab, setTab] = useState('By month');
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [summary, setSummary] = useState(EMPTY_SUMMARY);
  const [availableYears, setAvailableYears] = useState([now.getFullYear()]);
  const [days, setDays] = useState([]);
  const [totals, setTotals] = useState(EMPTY_TOTALS);
  const [label, setLabel] = useState('');
  const [loading, setLoading] = useState(true);
  const [activeDate, setActiveDate] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get('/contributor/earnings', { params: { month, year } })
      .then((response) => {
        if (cancelled) return;
        const data = response.data;
        setSummary(data.summary || EMPTY_SUMMARY);
        setAvailableYears(data.available_years?.length ? data.available_years : [year]);
        setDays(data.days || []);
        setTotals(data.totals || EMPTY_TOTALS);
        setLabel(data.label || '');
      })
      .catch((error) => console.error('Failed to load earnings', error))
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [month, year]);

  const exportCsv = () => {
    const header = ['Date', 'Total downloads', 'Total earnings', 'Subscriptions', 'On demand', 'Enhanced', 'Single & other', 'Cart sales', 'Clip packs', 'Enhanced video', 'Image downloads', 'Video downloads'];
    const rows = days.map((day) => [
      formatDate(day.date), day.total_downloads, day.total_earnings.toFixed(2),
      '-', '-', '-', day.image_earnings.toFixed(2),
      day.video_earnings.toFixed(2), '-', '-',
      day.image_downloads, day.video_downloads,
    ]);
    const csv = [header, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `earnings-${year}-${String(month).padStart(2, '0')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const years = useMemo(() => [...availableYears].sort((a, b) => b - a), [availableYears]);

  return (
    <div className="contributor-dashboard">
      <div className="page-shell">
        <ContributorSidebar />

        <div className="main-content">
          <ContributorHeader />

          <main className="content-area">
            <div className="flex flex-wrap items-baseline gap-x-8 gap-y-2">
              <h1 className="text-2xl font-bold text-slate-900">Earnings summary</h1>
              <div className="flex flex-wrap items-baseline gap-x-8 gap-y-1 text-sm text-slate-600">
                <span>
                  <span className="underline decoration-slate-300 underline-offset-4">Total earnings</span>{' '}
                  <span className="font-bold text-slate-900">{money(summary.total_earned)}</span>
                </span>
                <span>Total downloads <span className="font-bold text-slate-900">{summary.downloads_count}</span></span>
                <span>Referral earnings <span className="font-bold text-slate-900">Rs. 0.00</span></span>
                <span>Total referrals <span className="font-bold text-slate-900">0</span></span>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-6 border-b border-slate-200">
              {TABS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTab(item)}
                  className={`-mb-px border-b-2 pb-2.5 text-sm font-semibold transition ${
                    tab === item ? 'border-slate-900 text-slate-900' : 'border-transparent text-slate-400 hover:text-slate-600'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            {tab !== 'By month' ? (
              <p className="mt-10 text-center text-sm text-slate-400">
                {tab} reporting isn't tracked by this marketplace yet.
              </p>
            ) : (
              <>
                <h2 className="mt-6 text-xl font-bold text-slate-900">{label}</h2>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex gap-3">
                    <div className="relative">
                      <select
                        value={month}
                        onChange={(event) => setMonth(Number(event.target.value))}
                        className="appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm font-medium text-slate-700 outline-none focus:border-slate-400"
                      >
                        {MONTHS.map((name, index) => <option key={name} value={index + 1}>{name}</option>)}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    </div>
                    <div className="relative">
                      <select
                        value={year}
                        onChange={(event) => setYear(Number(event.target.value))}
                        className="appearance-none rounded-lg border border-slate-300 bg-white py-2 pl-3 pr-9 text-sm font-medium text-slate-700 outline-none focus:border-slate-400"
                      >
                        {years.map((y) => <option key={y} value={y}>{y}</option>)}
                      </select>
                      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={exportCsv}
                    disabled={loading || days.length === 0}
                    className="flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download className="h-4 w-4" /> Export (CSV)
                  </button>
                </div>

                <div className="mt-4 overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full min-w-[900px] border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th rowSpan={2} className="border-r border-slate-200 px-4 py-2 text-left align-bottom font-semibold">Date</th>
                        <th rowSpan={2} className="border-r border-slate-200 px-4 py-2 text-right align-bottom font-semibold">Total downloads</th>
                        <th rowSpan={2} className="border-r border-slate-200 px-4 py-2 text-right align-bottom font-semibold">Total earnings</th>
                        <th colSpan={4} className="border-r border-slate-200 px-4 py-2 text-center font-semibold">Images</th>
                        <th colSpan={3} className="border-r border-slate-200 px-4 py-2 text-center font-semibold">Videos</th>
                        <th colSpan={2} className="px-4 py-2 text-center font-semibold">Downloads by type</th>
                      </tr>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="border-r border-slate-100 px-4 py-2 text-right font-medium">Subscriptions</th>
                        <th className="border-r border-slate-100 px-4 py-2 text-right font-medium">On demand</th>
                        <th className="border-r border-slate-100 px-4 py-2 text-right font-medium">Enhanced</th>
                        <th className="border-r border-slate-200 px-4 py-2 text-right font-medium">Single &amp; other</th>
                        <th className="border-r border-slate-100 px-4 py-2 text-right font-medium">Cart sales</th>
                        <th className="border-r border-slate-100 px-4 py-2 text-right font-medium">Clip packs</th>
                        <th className="border-r border-slate-200 px-4 py-2 text-right font-medium">Enhanced video</th>
                        <th className="border-r border-slate-100 px-4 py-2 text-right font-medium">Image</th>
                        <th className="px-4 py-2 text-right font-medium">Video</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <tr><td colSpan={12} className="px-4 py-10 text-center text-slate-400">Loading…</td></tr>
                      ) : (
                        <>
                          <tr className="border-b border-slate-200 bg-slate-50 font-bold text-slate-900">
                            <td className="border-r border-slate-200 px-4 py-2.5">Monthly totals</td>
                            <td className="border-r border-slate-200 px-4 py-2.5 text-right">{totals.total_downloads}</td>
                            <td className="border-r border-slate-200 px-4 py-2.5 text-right">{money(totals.total_earnings)}</td>
                            <td className="border-r border-slate-100 px-4 py-2.5 text-right font-normal text-slate-400">-</td>
                            <td className="border-r border-slate-100 px-4 py-2.5 text-right font-normal text-slate-400">-</td>
                            <td className="border-r border-slate-100 px-4 py-2.5 text-right font-normal text-slate-400">-</td>
                            <td className="border-r border-slate-200 px-4 py-2.5 text-right">{dash(totals.image_earnings)}</td>
                            <td className="border-r border-slate-100 px-4 py-2.5 text-right">{dash(totals.video_earnings)}</td>
                            <td className="border-r border-slate-100 px-4 py-2.5 text-right font-normal text-slate-400">-</td>
                            <td className="border-r border-slate-200 px-4 py-2.5 text-right font-normal text-slate-400">-</td>
                            <td className="border-r border-slate-100 px-4 py-2.5 text-right">{totals.image_downloads || '-'}</td>
                            <td className="px-4 py-2.5 text-right">{totals.video_downloads || '-'}</td>
                          </tr>

                          {days.length === 0 ? (
                            <tr><td colSpan={12} className="px-4 py-10 text-center text-slate-400">No downloads in {label}.</td></tr>
                          ) : days.map((day) => (
                            <tr key={day.date} className="border-b border-slate-100 last:border-b-0">
                              <td className="border-r border-slate-100 px-4 py-2.5 font-semibold">
                                <button type="button" onClick={() => setActiveDate(day.date)} className="text-sky-600 hover:underline">
                                  {formatDate(day.date)}
                                </button>
                              </td>
                              <td className="border-r border-slate-100 px-4 py-2.5 text-right">{day.total_downloads}</td>
                              <td className="border-r border-slate-100 px-4 py-2.5 text-right">{money(day.total_earnings)}</td>
                              <td className="border-r border-slate-100 px-4 py-2.5 text-right text-slate-400">-</td>
                              <td className="border-r border-slate-100 px-4 py-2.5 text-right text-slate-400">-</td>
                              <td className="border-r border-slate-100 px-4 py-2.5 text-right text-slate-400">-</td>
                              <td className="border-r border-slate-100 px-4 py-2.5 text-right">{dash(day.image_earnings)}</td>
                              <td className="border-r border-slate-100 px-4 py-2.5 text-right">{dash(day.video_earnings)}</td>
                              <td className="border-r border-slate-100 px-4 py-2.5 text-right text-slate-400">-</td>
                              <td className="border-r border-slate-100 px-4 py-2.5 text-right text-slate-400">-</td>
                              <td className="border-r border-slate-100 px-4 py-2.5 text-right">{day.image_downloads || '-'}</td>
                              <td className="px-4 py-2.5 text-right">{day.video_downloads || '-'}</td>
                            </tr>
                          ))}
                        </>
                      )}
                    </tbody>
                  </table>
                </div>

                <p className="mt-4 text-xs text-slate-400">
                  We update your earnings data every hour. Days without any downloads are hidden. All earnings are reflected in Rs. (PKR).
                </p>
              </>
            )}
          </main>

          <ContributorFooter />
        </div>
      </div>

      {activeDate && <DayEarningsModal date={activeDate} onClose={() => setActiveDate(null)} />}
    </div>
  );
}
