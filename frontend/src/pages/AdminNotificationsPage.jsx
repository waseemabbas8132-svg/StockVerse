import { useCallback, useEffect, useState } from 'react';
import { Radio, Search, Send, User as UserIcon } from 'lucide-react';
import api from '../services/api';
import AdminLayout from '../components/admin/AdminLayout';
import SentNotificationsList from '../components/SentNotificationsList';

const SEARCH_DEBOUNCE_MS = 300;

/**
 * Admin composes a subject + message and sends it — as an in-app
 * notification AND an email — to one specific user (picked via search) or
 * to every user at once. Second tab reviews everything sent so far.
 */
export default function AdminNotificationsPage() {
  const [tab, setTab] = useState('compose');
  const [broadcast, setBroadcast] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [banner, setBanner] = useState(null);
  const [sentListRefreshTick, setSentListRefreshTick] = useState(0);

  const searchUsers = useCallback(async (q) => {
    setSearching(true);
    try {
      const { data } = await api.get('/admin/users/search', { params: q ? { q } : {} });
      setResults(data.users || []);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }, []);

  useEffect(() => {
    if (broadcast) return undefined;
    const timer = window.setTimeout(() => searchUsers(query), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query, broadcast, searchUsers]);

  const canSend = subject.trim() && message.trim() && (broadcast || selectedUser);

  const handleSend = async () => {
    if (!canSend) return;
    setSending(true);
    setBanner(null);
    try {
      const { data } = await api.post('/admin/notifications/send', {
        broadcast,
        user_id: broadcast ? undefined : selectedUser?.id,
        subject: subject.trim(),
        message: message.trim(),
      });
      setBanner({ type: 'success', text: data.message });
      setSubject('');
      setMessage('');
      setSelectedUser(null);
      setSentListRefreshTick((tick) => tick + 1);
    } catch (error) {
      setBanner({ type: 'error', text: error.response?.data?.message || 'Failed to send notification.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <AdminLayout title="Notifications" subtitle="Message a user, or your team, and keep a record of it">
      <div className="mx-auto max-w-2xl">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('compose')}
            className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              tab === 'compose' ? 'bg-slate-900 text-white' : 'bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            Compose
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
              tab === 'history' ? 'bg-slate-900 text-white' : 'bg-white text-slate-500 ring-1 ring-slate-200 hover:bg-slate-50'
            }`}
          >
            Sent History
          </button>
        </div>

        {banner && (
          <div className={`mt-4 rounded-xl px-4 py-3 text-sm font-medium ${banner.type === 'success' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
            {banner.text}
            <button type="button" className="float-right font-bold" onClick={() => setBanner(null)}>×</button>
          </div>
        )}

        {tab === 'history' && <SentNotificationsList refreshSignal={sentListRefreshTick} />}

        {tab === 'compose' && (
        <div className="mt-6 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
          {/* Target toggle */}
          <div className="mb-5 flex gap-2">
            <button
              type="button"
              onClick={() => { setBroadcast(false); setSelectedUser(null); }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                !broadcast ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
              }`}
            >
              <UserIcon className="h-4 w-4" /> Specific user
            </button>
            <button
              type="button"
              onClick={() => { setBroadcast(true); setSelectedUser(null); }}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${
                broadcast ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-500 hover:bg-slate-50'
              }`}
            >
              <Radio className="h-4 w-4" /> All users
            </button>
          </div>

          {/* User picker */}
          {!broadcast && (
            <div className="mb-5">
              <label className="mb-1.5 block text-sm font-semibold text-slate-700">Recipient</label>
              {selectedUser ? (
                <div className="flex items-center justify-between rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">{selectedUser.name}</p>
                    <p className="truncate text-xs text-slate-500">{selectedUser.email} · {selectedUser.role}</p>
                  </div>
                  <button type="button" onClick={() => setSelectedUser(null)} className="ml-3 shrink-0 text-xs font-semibold text-blue-600 hover:text-blue-700">
                    Change
                  </button>
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search by name or email…"
                      className="w-full rounded-xl border border-slate-200 py-2.5 pl-10 pr-4 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
                    />
                  </div>
                  <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-slate-100">
                    {searching ? (
                      <p className="px-3.5 py-3 text-xs text-slate-400">Searching…</p>
                    ) : results.length === 0 ? (
                      <p className="px-3.5 py-3 text-xs text-slate-400">No users found.</p>
                    ) : (
                      results.map((candidate) => (
                        <button
                          key={candidate.id}
                          type="button"
                          onClick={() => setSelectedUser(candidate)}
                          className="flex w-full items-center justify-between px-3.5 py-2.5 text-left transition hover:bg-slate-50"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-slate-800">{candidate.name}</p>
                            <p className="truncate text-xs text-slate-500">{candidate.email}</p>
                          </div>
                          <span className="ml-2 shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-slate-500">
                            {candidate.role}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </>
              )}
            </div>
          )}

          {broadcast && (
            <div className="mb-5 rounded-xl bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
              This will send an in-app notification and an email to every registered user.
            </div>
          )}

          {/* Subject + message */}
          <div className="mb-4">
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(event) => setSubject(event.target.value)}
              maxLength={150}
              placeholder="e.g. Scheduled maintenance tonight"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
            />
          </div>
          <div className="mb-6">
            <label className="mb-1.5 block text-sm font-semibold text-slate-700">Message</label>
            <textarea
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              maxLength={2000}
              rows={5}
              placeholder="Write the notification message…"
              className="w-full resize-none rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-blue-300 focus:ring-2 focus:ring-blue-100"
            />
          </div>

          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend || sending}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-blue-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {sending ? 'Sending…' : broadcast ? 'Send to all users' : 'Send notification'}
          </button>
        </div>
        )}
      </div>
    </AdminLayout>
  );
}
