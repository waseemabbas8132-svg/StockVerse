import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Ban, CheckCircle2, Clock, Eye, RotateCcw, Search, ShieldAlert } from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';

const ROLE_FILTERS = [
  { value: '', label: 'All roles' },
  { value: 'contributor', label: 'Contributors' },
  { value: 'customer', label: 'Customers' },
];

const STATUS_FILTERS = [
  { value: '', label: 'Any status' },
  { value: 'active', label: 'Active' },
  { value: 'restricted', label: 'Restricted' },
  { value: 'banned', label: 'Banned' },
  { value: 'pending_deletion', label: 'Pending Deletion' },
];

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

/** Admin console: browse every contributor/customer, restrict, ban (temporary or permanent), or reactivate. */
export default function AdminUsersPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState({ page: 1, last_page: 1, total: 0 });
  const [page, setPage] = useState(1);
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState(null);
  const [actionTarget, setActionTarget] = useState(null); // { user, kind: 'restrict'|'ban' }
  const [reason, setReason] = useState('');
  const [durationHours, setDurationHours] = useState(24);
  const [submitting, setSubmitting] = useState(false);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get('/admin/all-users', {
        params: {
          page,
          ...(role ? { role } : {}),
          ...(status ? { status } : {}),
          ...(query ? { q: query } : {}),
        },
      });
      setItems(response.data.items || []);
      setMeta({
        page: response.data.page || 1,
        last_page: response.data.last_page || 1,
        total: response.data.total || 0,
      });
    } catch (error) {
      console.error('Failed to load users', error);
    } finally {
      setLoading(false);
    }
  }, [page, role, status, query]);

  useEffect(() => { fetchUsers(); }, [fetchUsers]);

  const openAction = (user, kind) => {
    setActionTarget({ user, kind });
    setReason('');
    setDurationHours(24);
  };

  const submitAction = async () => {
    if (!actionTarget || !reason.trim()) return;
    setSubmitting(true);
    try {
      const until = durationHours ? new Date(Date.now() + durationHours * 3600 * 1000).toISOString() : null;
      const { data } = await api.post(`/admin/all-users/${actionTarget.user.id}/${actionTarget.kind}`, {
        reason: reason.trim(),
        until,
      });
      setBanner({ type: 'success', text: data.message });
      setActionTarget(null);
      await fetchUsers();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Action failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const reactivate = async (user) => {
    try {
      const { data } = await api.post(`/admin/all-users/${user.id}/reactivate`);
      setBanner({ type: 'success', text: data.message });
      await fetchUsers();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Action failed.' });
    }
  };

  const recover = async (user) => {
    try {
      const { data } = await api.post(`/admin/all-users/${user.id}/recover`);
      setBanner({ type: 'success', text: data.message });
      await fetchUsers();
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Action failed.' });
    }
  };

  return (
    <AdminLayout title="Manage Users" subtitle={`${meta.total} user${meta.total === 1 ? '' : 's'} total`}>
      <div className="mx-auto max-w-5xl">
        {banner && (
          <div className={`mt-4 rounded-xl px-4 py-3 text-sm font-medium ${banner.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
            {banner.text}
            <button type="button" className="float-right font-bold" onClick={() => setBanner(null)}>×</button>
          </div>
        )}

        {/* Filters */}
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <form
            className="relative min-w-[220px] flex-1"
            onSubmit={(event) => { event.preventDefault(); setPage(1); setQuery(event.target.elements.q.value.trim()); }}
          >
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input name="q" defaultValue={query} placeholder="Search name or email…" className="w-full rounded-full border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-sky-300 focus:ring-2 focus:ring-sky-100" />
          </form>
          <select value={role} onChange={(event) => { setPage(1); setRole(event.target.value); }} className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none">
            {ROLE_FILTERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <select value={status} onChange={(event) => { setPage(1); setStatus(event.target.value); }} className="rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none">
            {STATUS_FILTERS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </div>

        {/* Table */}
        <div className="mt-6 overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200">
          {loading ? (
            <div className="space-y-3 p-4">
              {Array.from({ length: 5 }, (_, index) => <div key={index} className="h-14 animate-pulse rounded-xl bg-slate-100" />)}
            </div>
          ) : items.length === 0 ? (
            <p className="p-10 text-center text-sm text-slate-400">No users match these filters.</p>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs font-semibold uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((user) => (
                  <tr key={user.id}>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-800">{user.name}</p>
                      <p className="text-xs text-slate-400">{user.email}</p>
                    </td>
                    <td className="px-4 py-3 capitalize text-slate-600">{user.role}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${STATUS_BADGE[user.status] || STATUS_BADGE.active}`}>
                        {user.status}
                      </span>
                      {user.suspended_until && (
                        <span className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" /> until {new Date(user.suspended_until).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                        </span>
                      )}
                      {user.suspension_reason && (
                        <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-slate-400" title={user.suspension_reason}>
                          {user.suspension_reason}
                        </p>
                      )}
                      {user.scheduled_deletion_at && (
                        <span className="mt-1 flex items-center gap-1 text-[11px] text-slate-400">
                          <Clock className="h-3 w-3" /> deletes {new Date(user.scheduled_deletion_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => navigate(`/admin/users/${user.id}`)}
                          className="flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-200 transition hover:bg-slate-200"
                        >
                          <Eye className="h-3.5 w-3.5" /> View Profile
                        </button>
                        {user.status === 'pending_deletion' ? (
                          <button
                            type="button"
                            onClick={() => recover(user)}
                            className="flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200 transition hover:bg-blue-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Recover account
                          </button>
                        ) : (
                          <>
                            {user.status !== 'active' && (
                              <button
                                type="button"
                                onClick={() => reactivate(user)}
                                className="flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 transition hover:bg-emerald-100"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Reactivate
                              </button>
                            )}
                            {user.status !== 'restricted' && (
                              <button
                                type="button"
                                onClick={() => openAction(user, 'restrict')}
                                className="flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-700 ring-1 ring-amber-200 transition hover:bg-amber-100"
                              >
                                <ShieldAlert className="h-3.5 w-3.5" /> Restrict
                              </button>
                            )}
                            {user.status !== 'banned' && (
                              <button
                                type="button"
                                onClick={() => openAction(user, 'ban')}
                                className="flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 transition hover:bg-rose-100"
                              >
                                <Ban className="h-3.5 w-3.5" /> Ban
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {meta.last_page > 1 && (
          <div className="mt-6 flex items-center justify-center gap-3">
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 disabled:opacity-40">Previous</button>
            <span className="text-xs text-slate-500">Page {meta.page} of {meta.last_page}</span>
            <button type="button" disabled={page >= meta.last_page} onClick={() => setPage(page + 1)} className="rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-700 ring-1 ring-slate-200 disabled:opacity-40">Next</button>
          </div>
        )}
      </div>

      {/* Restrict/Ban modal */}
      {actionTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 animate-fadeIn" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-slate-900/70 backdrop-blur-sm" onClick={() => !submitting && setActionTarget(null)} />
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl animate-scaleIn">
            <h2 className="text-lg font-bold capitalize text-slate-900">
              {actionTarget.kind} {actionTarget.user.name}
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              {actionTarget.kind === 'ban'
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
              <button
                type="button"
                onClick={() => setActionTarget(null)}
                disabled={submitting}
                className="flex-1 rounded-full border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={submitAction}
                disabled={submitting || !reason.trim()}
                className={`flex-1 rounded-full px-4 py-2.5 text-sm font-bold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  actionTarget.kind === 'ban' ? 'bg-rose-600 hover:bg-rose-500' : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                {submitting ? 'Applying…' : `Confirm ${actionTarget.kind}`}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
