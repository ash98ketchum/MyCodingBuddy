const VIEW_MS = 24 * 60 * 60 * 1000;
const MAX_KEYS = 50_000;
const lastViews = new Map<string, number>();

/** True once a day per key. Kept in memory: after a restart a view may count again, which does no harm. */
export const isNewView = (key: string, now = Date.now()): boolean => {
    const last = lastViews.get(key);
    if (last !== undefined && now - last < VIEW_MS) return false;
    if (lastViews.size >= MAX_KEYS) lastViews.clear();
    lastViews.set(key, now);
    return true;
};
