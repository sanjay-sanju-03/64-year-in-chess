/** Request guards for the public API routes. */

/** New collections one IP may start per window. Joining one that is already running is free. */
export const COLLECT_START_LIMIT = { perWindow: 6, windowMs: 10 * 60_000 };

/**
 * Browsers send Sec-Fetch-Site on fetches. Allow our own pages ("same-origin") and typed-in URLs ("none").
 * Requests without the header (curl, old browsers) are allowed: this only stops other websites
 * from calling the API from their visitors' browsers. It does not stop scripts, which can omit it.
 */
export function isAllowedFetchSite(headers: Headers): boolean {
  const site = headers.get("sec-fetch-site");
  return site === null || site === "same-origin" || site === "none";
}

/** Client IP as reported by Vercel's edge (x-real-ip / x-forwarded-for). */
export function clientIp(headers: Headers): string {
  return headers.get("x-real-ip")?.trim() || headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

/** Sliding-window limiter, in memory and per server instance. */
export class SlidingWindowLimiter {
  private hits = new Map<string, number[]>();
  constructor(
    private readonly limit: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
    private readonly maxKeys = 10_000,
  ) {}

  take(key: string): { ok: true } | { ok: false; retryAfterSec: number } {
    const t = this.now();
    const recent = (this.hits.get(key) ?? []).filter((x) => t - x < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return { ok: false, retryAfterSec: Math.max(1, Math.ceil((recent[0] + this.windowMs - t) / 1000)) };
    }
    recent.push(t);
    this.hits.set(key, recent);
    if (this.hits.size > this.maxKeys) this.prune(t);
    return { ok: true };
  }

  private prune(t: number) {
    for (const [k, a] of this.hits) if (a.length === 0 || t - a[a.length - 1] >= this.windowMs) this.hits.delete(k);
  }
}
