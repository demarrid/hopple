/**
 * Fixed-window counters, in memory. Per server instance, so a determined
 * caller spread across instances gets a few more tries; that is acceptable
 * for stopping floods, which is all this is for.
 */
const windows = new Map<string, { count: number; resetAt: number }>();

export function rateLimited(key: string, limit: number, windowSeconds: number): boolean {
    const now = Date.now();
    const entry = windows.get(key);
    if (!entry || entry.resetAt <= now) {
        windows.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
        if (windows.size > 50_000) {
            for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k);
        }
        return false;
    }
    entry.count++;
    return entry.count > limit;
}
