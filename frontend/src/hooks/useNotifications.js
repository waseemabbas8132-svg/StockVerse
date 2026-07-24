import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';

const POLL_INTERVAL_MS = 20000;

/**
 * Polls the notification inbox (admin approve/reject, and anything else
 * routed through Laravel's ->notify()) — these must reach the contributor
 * even if they were offline when the admin acted, unlike the ephemeral
 * AI-review-complete toast which only fires while the portfolio is open.
 */
export default function useNotifications() {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const mountedRef = useRef(true);

  const fetchNotifications = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications');
      if (!mountedRef.current) return;
      setNotifications(data.notifications || []);
      setUnreadCount(data.unread_count || 0);
    } catch {
      // Silent — the bell just keeps showing the last known state until the next poll.
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    fetchNotifications();
    const interval = window.setInterval(fetchNotifications, POLL_INTERVAL_MS);
    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
    };
  }, [fetchNotifications]);

  const markRead = useCallback(async (id) => {
    setNotifications((current) => current.map((item) => (
      item.id === id && !item.read_at ? { ...item, read_at: new Date().toISOString() } : item
    )));
    setUnreadCount((current) => Math.max(0, current - 1));
    try {
      await api.post(`/notifications/${id}/read`);
    } catch {
      // Next poll reconciles state if this failed silently.
    }
  }, []);

  const markAllRead = useCallback(async () => {
    setNotifications((current) => current.map((item) => (
      item.read_at ? item : { ...item, read_at: new Date().toISOString() }
    )));
    setUnreadCount(0);
    try {
      await api.post('/notifications/read-all');
    } catch {
      // Next poll reconciles state if this failed silently.
    }
  }, []);

  return { notifications, unreadCount, markRead, markAllRead, refresh: fetchNotifications };
}
