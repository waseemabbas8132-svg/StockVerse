import { useEffect, useState } from 'react';
import { Radio, User as UserIcon } from 'lucide-react';
import api from '../services/api';

const formatDate = (isoString) => new Date(isoString).toLocaleString(undefined, {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

/** Admin's own history of sent notifications — click any row to read the full message. */
export default function SentNotificationsList({ refreshSignal = 0 }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api.get('/admin/notifications/sent')
      .then((response) => { if (!cancelled) setItems(response.data.items || []); })
      .catch(() => { if (!cancelled) setItems([]); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [refreshSignal]);

  if (loading) {
    return <p className="mt-8 text-center text-sm text-slate-400">Loading…</p>;
  }

  if (items.length === 0) {
    return <p className="mt-8 text-center text-sm text-slate-400">No notifications sent yet.</p>;
  }

  return (
    <div className="mt-6 space-y-2">
      {items.map((item) => {
        const expanded = expandedId === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setExpandedId(expanded ? null : item.id)}
            className="block w-full rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-slate-200 transition hover:ring-slate-300"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold text-slate-900">{item.subject}</p>
                <p className={`mt-1 text-sm text-slate-600 ${expanded ? 'whitespace-pre-wrap' : 'truncate'}`}>
                  {item.message}
                </p>
              </div>
              <span className="shrink-0 text-xs text-slate-400">{formatDate(item.created_at)}</span>
            </div>
            <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-slate-500">
              {item.broadcast ? (
                <>
                  <Radio className="h-3.5 w-3.5" />
                  Broadcast to {item.recipient_count} user{item.recipient_count === 1 ? '' : 's'}
                </>
              ) : (
                <>
                  <UserIcon className="h-3.5 w-3.5" />
                  {item.recipient_name || 'Unknown user'} ({item.recipient_email || 'no email on file'})
                </>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
}
