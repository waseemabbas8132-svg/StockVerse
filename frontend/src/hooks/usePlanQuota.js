import { useCallback, useEffect, useSyncExternalStore } from 'react';
import api from '../services/api';
import { createQuotaStore } from '../utils/quotaStore';

const store = createQuotaStore({
  quota: { images_remaining: 0, videos_remaining: 0, has_plan: false },
  loading: true,
});

/** Exported so non-hook code (e.g. the direct-download helper) can refresh the shared pool state after a re-download consumes a credit server-side. */
export async function refetchPlanQuota() {
  try {
    const { data } = await api.get('/customer/plan-quota');
    store.set((current) => ({ ...current, quota: data, loading: false }));
  } catch (error) {
    console.error('Failed to load plan download quota', error);
    store.set((current) => ({ ...current, loading: false }));
  }
}

const refetch = refetchPlanQuota;

/**
 * The customer's shared plan-download pool (from paid plan purchases —
 * usable on any image/video sitewide). `null` remaining = unlimited.
 * `has_plan` says whether they EVER bought a plan: exhausted subscribers
 * get "Upgrade" + the limit modal, first-time visitors get "Buy Plan" and
 * go straight to the plans page. Backed by a shared store so the instant
 * the pool empties, every mounted button flips together.
 */
export default function usePlanQuota() {
  const { quota, loading } = useSyncExternalStore(store.subscribe, store.get);

  useEffect(() => { refetch(); }, []);

  /** null (unlimited) | number of downloads left for this content type. */
  const remainingFor = useCallback((contentType) => (
    contentType === 'video' ? quota.videos_remaining : quota.images_remaining
  ), [quota]);

  const hasCapacityFor = useCallback((contentType) => {
    const remaining = remainingFor(contentType);
    return remaining === null || remaining > 0;
  }, [remainingFor]);

  /**
   * Returns { success, order } on a claim. On failure, `limitReached` is
   * only true for customers who actually HAD a plan (upgrade story); a
   * customer who never subscribed simply gets { success: false } so the
   * caller routes them to the plans page to buy their first plan.
   */
  const claim = useCallback(async (image) => {
    if (!hasCapacityFor(image.content_type)) {
      return { success: false, limitReached: quota.has_plan === true };
    }

    try {
      const { data } = await api.post('/customer/orders/plan-download', { upload_id: image.id });
      await refetch();
      return { success: true, order: data.order };
    } catch (error) {
      const limitReached = error.response?.data?.limit_reached === true;
      await refetch();
      return { success: false, limitReached };
    }
  }, [hasCapacityFor, quota.has_plan]);

  return {
    images_remaining: quota.images_remaining,
    videos_remaining: quota.videos_remaining,
    hasPlan: quota.has_plan === true,
    loading,
    remainingFor,
    hasCapacityFor,
    claim,
    refetch,
  };
}
