/**
 * Small fixed-window rate limiter held in memory.
 *
 * Best effort only: each server instance keeps its own counts, so it slows down casual
 * abuse but is not a substitute for a limiter at the edge (host firewall / WAF). Public
 * enquiry tables also have a database-level throttle (migration 11), which cannot be
 * bypassed by calling the Supabase API directly.
 */
export interface RateLimiter {
  /** Records one attempt; false means the caller is over the limit. */
  allow(key: string): boolean;
}

export function createRateLimiter(options: {
  limit: number;
  windowMs: number;
  now?: () => number;
  maxKeys?: number;
}): RateLimiter {
  const now = options.now ?? Date.now;
  const maxKeys = options.maxKeys ?? 5000;
  const hits = new Map<string, { count: number; resetAt: number }>();

  return {
    allow(key: string) {
      const t = now();
      let entry = hits.get(key);
      if (!entry || entry.resetAt <= t) {
        if (hits.size >= maxKeys) {
          for (const [k, v] of hits) if (v.resetAt <= t) hits.delete(k);
          if (hits.size >= maxKeys) hits.delete(hits.keys().next().value as string);
        }
        entry = { count: 0, resetAt: t + options.windowMs };
        hits.set(key, entry);
      }
      entry.count += 1;
      return entry.count <= options.limit;
    },
  };
}

/** First address in x-forwarded-for (set by the hosting proxy), else x-real-ip. */
export function clientAddress(headers: { get(name: string): string | null }): string | null {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headers.get("x-real-ip")?.trim() || null;
}
