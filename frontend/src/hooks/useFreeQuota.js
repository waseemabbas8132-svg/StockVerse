import { useCallback, useEffect, useSyncExternalStore } from 'react';
import api from '../services/api';
import { createQuotaStore } from '../utils/quotaStore';

const store = createQuotaStore({
  quota: { images_remaining: 0, videos_remaining: 0, images_limit: 0, videos_limit: 0 },
  loading: true,
});

async function refetch() {
  try {
    const { data } = await api.get('/customer/free-quota');
    store.set((current) => ({ ...current, quota: data, loading: false }));
  } catch (error) {
    console.error('Failed to load free-download quota', error);
    store.set((current) => ({ ...current, loading: false }));
  }
}

/**
 * Tracks the new-customer free-download quota (no plan needed) and exposes
 * `claim(image)` to attempt one — callers fall back to the plan flow when
 * no free quota is left. Backed by a shared store: the moment the last free
 * download is used, EVERY mounted card/button flips at once.
 */
export default function useFreeQuota() {
  const { quota, loading } = useSyncExternalStore(store.subscribe, store.get);

  useEffect(() => { refetch(); }, []);

  const remainingFor = useCallback((contentType) => (
    contentType === 'video' ? quota.videos_remaining : quota.images_remaining
  ), [quota]);

  /** Returns { success, order } on a free claim, or { success: false } when quota is exhausted (or the request fails) so the caller can send the user to the paid flow instead. */
  const claim = useCallback(async (image) => {
    if (remainingFor(image.content_type) <= 0) return { success: false };

    try {
      const { data } = await api.post('/customer/orders/free', { upload_id: image.id });
      await refetch();
      return { success: true, order: data.order };
    } catch (error) {
      console.error('Free download claim failed', error);
      await refetch();
      return { success: false };
    }
  }, [remainingFor]);

  return { ...quota, loading, remainingFor, claim, refetch };
}
