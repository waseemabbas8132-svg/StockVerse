/**
 * Tiny module-level store shared by every component that mounts the same
 * quota hook. One download/claim/purchase anywhere updates ALL mounted
 * cards, buttons, and badges at the same instant — no per-component copies
 * of the quota going stale.
 */
export function createQuotaStore(initialState) {
  let state = initialState;
  const listeners = new Set();

  return {
    get: () => state,
    set: (next) => {
      state = typeof next === 'function' ? next(state) : next;
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
