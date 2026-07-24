import { useEffect, useRef, useState } from 'react';
import { ArrowUpCircle, Ban, Bell, Check, DollarSign, Megaphone, SendHorizontal, ShieldAlert, Trash2, X } from 'lucide-react';
import useNotifications from '../hooks/useNotifications';

const DECISION_COPY = {
  approved: {
    icon: Check,
    iconClass: 'bg-emerald-100 text-emerald-600',
    verb: (type) => `Your ${type} was approved`,
  },
  rejected: {
    icon: X,
    iconClass: 'bg-rose-100 text-rose-600',
    verb: (type) => `Your ${type} was rejected`,
  },
  removed: {
    icon: Trash2,
    iconClass: 'bg-slate-200 text-slate-600',
    verb: (type) => `Your ${type} was removed from the marketplace`,
  },
};

const ACCOUNT_STATUS_COPY = {
  banned: { icon: Ban, iconClass: 'bg-rose-100 text-rose-600', title: 'Your account has been banned' },
  restricted: { icon: ShieldAlert, iconClass: 'bg-amber-100 text-amber-600', title: 'Your account has been restricted' },
  reactivated: { icon: Check, iconClass: 'bg-emerald-100 text-emerald-600', title: 'Your account has been reactivated' },
};

const timeAgo = (isoString) => {
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 1000));
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
};

/**
 * Bell + dropdown notification inbox. Currently populated by admin
 * approve/reject actions (ContentModeratedNotification on the backend) —
 * generic enough to render whatever future ->notify() calls add, as long as
 * they carry a recognized `data.type`.
 */
export default function NotificationBell({ dark = false } = {}) {
  const { notifications, unreadCount, markRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const [expandedId, setExpandedId] = useState(null);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const handleClickOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  // Click a notification to expand it in place and read the full text —
  // collapses again on a second click. First click also marks it read.
  const renderRow = (item, { icon: Icon, iconClass, title, subtitle, detail }) => {
    const isUnread = !item.read_at;
    const expanded = expandedId === item.id;

    return (
      <button
        key={item.id}
        type="button"
        onClick={() => {
          if (isUnread) markRead(item.id);
          setExpandedId(expanded ? null : item.id);
        }}
        aria-expanded={expanded}
        className={`block w-full px-4 py-3 text-left transition hover:bg-slate-50 ${isUnread ? 'bg-blue-50/60' : ''}`}
      >
        <span className="flex items-start gap-3">
          <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${iconClass}`}>
            <Icon className="h-4 w-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-slate-800">{title}</span>
            {subtitle && (
              <span className={`block text-xs text-slate-500 ${expanded ? 'whitespace-pre-wrap' : 'truncate'}`}>
                {subtitle}
              </span>
            )}
            {detail && (
              <span className={`mt-0.5 block text-xs text-slate-400 ${expanded ? 'whitespace-pre-wrap' : 'truncate'}`}>
                {detail}
              </span>
            )}
            <span className="mt-1 block text-[11px] text-slate-400">{timeAgo(item.created_at)}</span>
          </span>
          {isUnread && <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-blue-500" aria-hidden="true" />}
        </span>
      </button>
    );
  };

  const renderItem = (item) => {
    if (item.type === 'content_submitted') {
      const { content_type: contentType, title, filename } = item.data;
      return renderRow(item, {
        icon: SendHorizontal,
        iconClass: 'bg-sky-100 text-sky-600',
        title: `Your ${contentType === 'video' ? 'video' : 'image'} was submitted for review`,
        subtitle: title || filename,
      });
    }

    if (item.type === 'content_moderated') {
      const { decision, content_type: contentType, title, filename, reason } = item.data;
      const copy = DECISION_COPY[decision];
      if (!copy) return null;
      return renderRow(item, {
        icon: copy.icon,
        iconClass: copy.iconClass,
        title: copy.verb(contentType === 'video' ? 'video' : 'image'),
        subtitle: title || filename,
        detail: reason,
      });
    }

    if (item.type === 'content_downloaded') {
      const { content_type: contentType, title, filename, customer_name: customerName, earning_amount: earningAmount, currency } = item.data;
      return renderRow(item, {
        icon: DollarSign,
        iconClass: 'bg-emerald-100 text-emerald-600',
        title: `${customerName || 'Someone'} downloaded your ${contentType === 'video' ? 'video' : 'image'}`,
        subtitle: title || filename,
        detail: `You earned ${currency === 'PKR' ? 'Rs. ' : '$'}${Number(earningAmount).toLocaleString()}`,
      });
    }

    if (item.type === 'plan_limit_reached') {
      const { content_type: contentType, title } = item.data;
      return renderRow(item, {
        icon: ArrowUpCircle,
        iconClass: 'bg-amber-100 text-amber-600',
        title: `You've used every ${contentType === 'video' ? 'video' : 'image'} in your plan`,
        subtitle: title,
        detail: 'Check your email to upgrade and keep downloading.',
      });
    }

    if (item.type === 'admin_message') {
      const { subject, message } = item.data;
      return renderRow(item, {
        icon: Megaphone,
        iconClass: 'bg-blue-100 text-blue-600',
        title: subject,
        subtitle: message,
      });
    }

    if (item.type === 'account_status') {
      const { action, reason, until } = item.data;
      const copy = ACCOUNT_STATUS_COPY[action];
      if (!copy) return null;
      const untilText = until ? `Until ${new Date(until).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}` : null;
      return renderRow(item, {
        icon: copy.icon,
        iconClass: copy.iconClass,
        title: copy.title,
        subtitle: reason,
        detail: untilText,
      });
    }

    return null;
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className={`relative flex h-9 w-9 items-center justify-center rounded-full transition ${
          dark
            ? 'text-slate-300 hover:bg-white/10 hover:text-white'
            : 'text-slate-500 hover:bg-slate-100 hover:text-slate-700'
        }`}
        aria-label="Notifications"
        aria-expanded={open}
      >
        <Bell className="h-5 w-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 animate-scaleIn">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h3 className="text-sm font-bold text-slate-900">Notifications</h3>
            {unreadCount > 0 && (
              <button type="button" onClick={markAllRead} className="text-xs font-semibold text-blue-600 hover:text-blue-700">
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {notifications.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-400">No notifications yet.</p>
            ) : (
              notifications.map(renderItem)
            )}
          </div>
        </div>
      )}
    </div>
  );
}
