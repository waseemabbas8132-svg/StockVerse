import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Ban, CheckCircle2, Clock, Coins, DollarSign, Download, Film, HardDrive, Image as ImageIcon,
  Receipt, RotateCcw, ShieldAlert, ShieldCheck, UploadCloud, Wallet,
} from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';
import StatCard from '../components/admin/StatCard';
import { formatBytes } from '../utils/videoValidation';

const STATUS_BADGE = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  restricted: 'bg-amber-50 text-amber-700 ring-amber-200',
  banned: 'bg-rose-50 text-rose-700 ring-rose-200',
  pending_deletion: 'bg-slate-100 text-slate-600 ring-slate-300',
};

const DURATION_PRESETS = [
  { label: '24 hours', hours: 24 },
  { label: '7 days', hours: 24 * 7 },
  { label: '30 days', hours: 24 * 30 },
  { label: 'Permanent', hours: null },
];

/** Admin's read-through of a single user's account + activity — opened via "View Profile" from Manage Users. */
export default function AdminUserProfilePage() {
  const { userId } = useParams();
  const navigate = useNavigate();

  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [actionKind, setActionKind] = useState(null); // 'restrict' | 'ban'
  const [reason, setReason] = useState('');
  const [durationHours, setDurationHours] = useState(24);
  const [submitting, setSubmitting] = useState(false);

  const [limitOverrides, setLimitOverrides] = useState({ daily: '', weekly: '' });
  const [savingLimits, setSavingLimits] = useState(false);

  const [payoutOpen, setPayoutOpen] = useState(false);
  const [payoutForm, setPayoutForm] = useState({ amount: '', note: '' });
  const [savingPayout, setSavingPayout] = useState(false);

  const fetchUser = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/admin/all-users/${userId}`);
      setUser(data.user);
      if (data.user.upload_quota) {
        setLimitOverrides({
          daily: data.user.upload_quota.daily_override == null ? '' : String(data.user.upload_quota.daily_override),
          weekly: data.user.upload_quota.weekly_override == null ? '' : String(data.user.upload_quota.weekly_override),
        });
      }
    } catch (error) {
      console.error('Failed to load user profile', error);
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => { fetchUser(); }, [fetchUser]);

  const saveUploadLimits = async () => {
    setSavingLimits(true);
    try {
      const { data } = await api.put(`/admin/all-users/${userId}/upload-limits`, {
        daily_upload_limit_override: limitOverrides.daily === '' ? null : Number(limitOverrides.daily),
        weekly_upload_limit_override: limitOverrides.weekly === '' ? null : Number(limitOverrides.weekly),
      });
      setBanner({ type: 'success', text: data.message });
      await fetchUser();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Failed to save upload limits.' });
    } finally {
      setSavingLimits(false);
    }
  };

  const submitPayout = async () => {
    if (!payoutForm.amount || Number(payoutForm.amount) <= 0) return;
    setSavingPayout(true);
    try {
      const { data } = await api.post(`/admin/all-users/${userId}/payouts`, {
        amount: Number(payoutForm.amount),
        note: payoutForm.note.trim() || null,
      });
      setBanner({ type: 'success', text: data.message });
      setPayoutOpen(false);
      setPayoutForm({ amount: '', note: '' });
      await fetchUser();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Failed to record payout.' });
    } finally {
      setSavingPayout(false);
    }
  };

  const openAction = (kind) => { setActionKind(kind); setReason(''); setDurationHours(24); };

  const submitAction = async () => {
    if (!reason.trim()) return;
    setSubmitting(true);
    try {
      const until = durationHours ? new Date(Date.now() + durationHours * 3600 * 1000).toISOString() : null;
      const { data } = await api.post(`/admin/all-users/${userId}/${actionKind}`, { reason: reason.trim(), until });
      setBanner({ type: 'success', text: data.message });
      setActionKind(null);
      await fetchUser();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Action failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const reactivate = async () => {
    try {
      const { data } = await api.post(`/admin/all-users/${userId}/reactivate`);
      setBanner({ type: 'success', text: data.message });
      await fetchUser();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Action failed.' });
    }
  };

  const recover = async () => {
    try {
      const { data } = await api.post(`/admin/all-users/${userId}/recover`);
      setBanner({ type: 'success', text: data.message });
      await fetchUser();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Action failed.' });
    }
  };

  return (
    <AdminLayout title={loading ? 'User Profile' : user?.name} subtitle={user?.email}>
      <div className="mx-auto max-w-5xl">
        {banner && (
          <div className={`mt-4 rounded-xl px-4 py-3 text-sm font-medium ${banner.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
            {banner.text}
            <button type="button" className="float-right font-bold" onClick={() => setBanner(null)}>×</button>
          </div>
        )}

        {loading ? (
          <div className="mt-6 h-40 animate-pulse rounded-2xl bg-white ring-1 ring-slate-100" />
        ) : !user ? (
          <p className="mt-16 text-center text-sm text-slate-400">User not found.</p>
        ) : (
          <>
            {/* Header card */}
            <div className="mt-6 flex flex-col gap-5 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-slate-200 text-2xl font-bold text-slate-500">
                  {user.name?.charAt(0).toUpperCase()}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-slate-900">{user.name}</h2>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold uppercase text-slate-500">{user.role}</span>
                    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${STATUS_BADGE[user.status] || STATUS_BADGE.active}`}>
                      {user.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-400">{user.email}</p>
                  <p className="mt-0.5 text-xs text-slate-400">Member since {new Date(user.created_at).toLocaleDateString()}</p>
                  {user.suspended_until && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                      <Clock className="h-3 w-3" /> until {new Date(user.suspended_until).toLocaleString()}
                    </p>
                  )}
                  {user.suspension_reason && <p className="mt-0.5 text-xs text-slate-400">Reason: {user.suspension_reason}</p>}
                  {user.scheduled_deletion_at && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                      <Clock className="h-3 w-3" /> deletes {new Date(user.scheduled_deletion_at).toLocaleDateString()}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {user.status === 'pending_deletion' ? (
                  <button type="button" onClick={recover} className="flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-100">
                    <RotateCcw className="h-3.5 w-3.5" /> Recover account
                  </button>
                ) : (
                  <>
                    {user.status !== 'active' && (
                      <button type="button" onClick={reactivate} className="flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Reactivate
                      </button>
                    )}
                    {user.status !== 'restricted' && (
                      <button type="button" onClick={() => openAction('restrict')} className="flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-700 ring-1 ring-amber-200 hover:bg-amber-100">
                        <ShieldAlert className="h-3.5 w-3.5" /> Restrict
                      </button>
                    )}
                    {user.status !== 'banned' && (
                      <button type="button" onClick={() => openAction('ban')} className="flex items-center gap-1 rounded-full bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100">
                        <Ban className="h-3.5 w-3.5" /> Ban
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Contributor stats */}
            {user.contributor_stats && (
              <>
                <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
                  <StatCard icon={ImageIcon} label="Images" value={user.contributor_stats.images} tone="slate" />
                  <StatCard icon={Film} label="Videos" value={user.contributor_stats.videos} tone="violet" />
                  <StatCard icon={ShieldCheck} label="Published" value={user.contributor_stats.published} tone="emerald" />
                  <StatCard icon={ShieldAlert} label="Manual Review" value={user.contributor_stats.manual_review} tone="amber" />
                  <StatCard icon={ShieldAlert} label="Rejected" value={user.contributor_stats.rejected} tone="rose" />
                  <StatCard icon={HardDrive} label="Storage Used" value={formatBytes(user.contributor_stats.storage_bytes)} tone="blue" />
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/admin/content?search=${encodeURIComponent(user.email)}`)}
                  className="mt-4 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  View all content →
                </button>

                {/* Upload limit override */}
                {user.upload_quota && (
                  <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                    <div className="flex items-center gap-2">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                        <UploadCloud className="h-4 w-4" />
                      </span>
                      <div>
                        <h2 className="text-sm font-bold text-slate-900">Upload Limits</h2>
                        <p className="text-xs text-slate-400">
                          Currently used {user.upload_quota.daily_used}/{user.upload_quota.daily_limit} today ·{' '}
                          {user.upload_quota.weekly_used}/{user.upload_quota.weekly_limit} this week.
                          {user.upload_quota.daily_override == null && user.upload_quota.weekly_override == null && ' Using the site-wide default.'}
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap items-end gap-3">
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Daily override</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="Site default"
                          value={limitOverrides.daily}
                          onChange={(event) => setLimitOverrides((current) => ({ ...current, daily: event.target.value }))}
                          className="w-32 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-semibold text-slate-700">Weekly override</label>
                        <input
                          type="number"
                          min="0"
                          placeholder="Site default"
                          value={limitOverrides.weekly}
                          onChange={(event) => setLimitOverrides((current) => ({ ...current, weekly: event.target.value }))}
                          className="w-32 rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={saveUploadLimits}
                        disabled={savingLimits}
                        className="rounded-full bg-blue-600 px-5 py-2 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {savingLimits ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                    <p className="mt-2 text-[11px] text-slate-400">Leave blank to use the site-wide default set in Plans → Contributor Upload Limits.</p>
                  </div>
                )}

                {/* Earnings & payouts */}
                {user.contributor_earnings && (
                  <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                          <Wallet className="h-4 w-4" />
                        </span>
                        <div>
                          <h2 className="text-sm font-bold text-slate-900">Earnings &amp; Payouts</h2>
                          <p className="text-xs text-slate-400">What this contributor has earned from paid downloads vs. what's actually been paid out.</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setPayoutOpen(true); setPayoutForm({ amount: '', note: '' }); }}
                        className="rounded-full bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-500"
                      >
                        Record Payout
                      </button>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
                      <StatCard icon={Download} label="Paid Downloads" value={user.contributor_earnings.paid_downloads} tone="slate" />
                      <StatCard icon={Coins} label="Total Earned" value={`Rs. ${user.contributor_earnings.total_earned.toLocaleString()}`} tone="emerald" />
                      <StatCard icon={Wallet} label="Total Paid Out" value={`Rs. ${user.contributor_earnings.total_paid_out.toLocaleString()}`} tone="blue" />
                      <StatCard
                        icon={DollarSign}
                        label="Balance Due"
                        value={`Rs. ${user.contributor_earnings.balance_due.toLocaleString()}`}
                        tone={user.contributor_earnings.balance_due > 0 ? 'amber' : 'slate'}
                      />
                    </div>

                    {user.contributor_earnings.recent_payouts.length > 0 && (
                      <div className="mt-4 border-t border-slate-100 pt-4">
                        <p className="mb-2 text-xs font-semibold text-slate-700">Recent payouts</p>
                        <ul className="space-y-1.5">
                          {user.contributor_earnings.recent_payouts.map((payout) => (
                            <li key={payout.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-xs">
                              <span className="text-slate-600">
                                {new Date(payout.paid_at).toLocaleDateString()}
                                {payout.note && <span className="text-slate-400"> · {payout.note}</span>}
                              </span>
                              <span className="font-semibold text-slate-900">Rs. {payout.amount.toLocaleString()}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {/* Customer stats */}
            {user.customer_stats && (
              <>
                <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-3">
                  <StatCard icon={Receipt} label="Total Orders" value={user.customer_stats.total_orders} tone="slate" />
                  <StatCard icon={ShieldCheck} label="Paid Orders" value={user.customer_stats.paid_orders} tone="emerald" />
                  <StatCard icon={DollarSign} label="Total Spent" value={`Rs. ${user.customer_stats.total_spent.toLocaleString()}`} tone="blue" />
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/admin/orders?q=${encodeURIComponent(user.email)}`)}
                  className="mt-4 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  View all orders →
                </button>
              </>
            )}
          </>
        )}
      </div>

      {/* Restrict/Ban modal */}
      {actionKind && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => !submitting && setActionKind(null)} />
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <h2 className="text-lg font-bold capitalize text-slate-900">{actionKind} {user?.name}</h2>
            <p className="mt-1 text-xs text-slate-400">
              {actionKind === 'ban'
                ? 'Blocks login entirely. Any active session is ended immediately.'
                : 'Account can still log in and browse, but cannot upload or place orders.'}
            </p>

            <label className="mb-1.5 mt-4 block text-sm font-semibold text-slate-700">Duration</label>
            <div className="grid grid-cols-4 gap-2">
              {DURATION_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setDurationHours(preset.hours)}
                  className={`rounded-xl border px-2 py-2 text-xs font-semibold transition ${
                    durationHours === preset.hours ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <label className="mb-1.5 mt-4 block text-sm font-semibold text-slate-700">Reason</label>
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              rows={3}
              placeholder="Why is this account being restricted/banned? (shown to the user)"
              className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
            />

            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setActionKind(null)} disabled={submitting} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={submitAction}
                disabled={submitting || !reason.trim()}
                className={`flex-1 rounded-full px-4 py-2.5 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  actionKind === 'ban' ? 'bg-rose-600 hover:bg-rose-500' : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                {submitting ? 'Applying…' : `Confirm ${actionKind}`}
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Record payout modal */}
      {payoutOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => !savingPayout && setPayoutOpen(false)} />
          <div className="relative w-full max-w-sm rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <h2 className="text-lg font-bold text-slate-900">Record Payout — {user?.name}</h2>
            <p className="mt-1 text-xs text-slate-400">
              Log a payment you've already made to this contributor (bank transfer, etc.). This doesn't send money — it's bookkeeping only.
              {user?.contributor_earnings && ` Balance due: Rs. ${user.contributor_earnings.balance_due.toLocaleString()}.`}
            </p>

            <label className="mb-1.5 mt-4 block text-sm font-semibold text-slate-700">Amount (Rs.)</label>
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={payoutForm.amount}
              onChange={(event) => setPayoutForm((current) => ({ ...current, amount: event.target.value }))}
              placeholder="0.00"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
            />

            <label className="mb-1.5 mt-4 block text-sm font-semibold text-slate-700">Note (optional)</label>
            <input
              value={payoutForm.note}
              onChange={(event) => setPayoutForm((current) => ({ ...current, note: event.target.value }))}
              placeholder="e.g. Bank transfer ref #1234"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
            />

            <div className="mt-5 flex gap-2">
              <button type="button" onClick={() => setPayoutOpen(false)} disabled={savingPayout} className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                Cancel
              </button>
              <button
                type="button"
                onClick={submitPayout}
                disabled={savingPayout || !payoutForm.amount || Number(payoutForm.amount) <= 0}
                className="flex-1 rounded-full bg-emerald-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {savingPayout ? 'Saving…' : 'Record Payout'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
