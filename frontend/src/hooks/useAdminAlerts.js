import { useCallback, useEffect, useRef, useState } from 'react';
import api from '../services/api';

const POLL_INTERVAL_MS = 20000;

/** Polls admin's own notification feed — content that needs a manual decision. */
export default function useAdminAlerts() {
  const [alerts, setAlerts] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const mountedRef = useRef(true);

  const fetchAlerts = useCallback(async () => {
    try {
      const { data } = await api.get('/admin/alerts');
      if (!mountedRef.current) return;
      setAlerts(data.alerts || []);
      setUnreadCount(data.unread_count || 0);
    } catch {
      // Silent — the bell keeps showing the last known state until the next poll.
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    fetchAlerts();
    const interval = window.setInterval(fetchAlerts, POLL_INTERVAL_MS);
    return () => {
      mountedRef.current = false;
      window.clearInterval(interval);
    };
  }, [fetchAlerts]);

  const markRead = useCallback(async (id) => {
    setAlerts((current) => current.map((item) => (
      item.id === id && !item.read_at ? { ...item, read_at: new Date().toISOString() } : item
    )));
    setUnreadCount((current) => Math.max(0, current - 1));
    try {
      await api.post(`/admin/alerts/${id}/read`);
    } catch {
      // Next poll reconciles state if this failed silently.
    }
  }, []);

  const markAllRead = useCallback(async () => {
    setAlerts((current) => current.map((item) => (item.read_at ? item : { ...item, read_at: new Date().toISOString() })));
    setUnreadCount(0);
    try {
      await api.post('/admin/alerts/read-all');
    } catch {
      // Next poll reconciles state if this failed silently.
    }
  }, []);

  return { alerts, unreadCount, markRead, markAllRead };
}
