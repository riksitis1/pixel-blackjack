export interface RateCheckResult {
  allowed: boolean;
  retryAfterMs: number;
}

/**
 * Simple per-key cooldown limiter for popups, money transfers, and social actions.
 */
export class CooldownLimiter {
  private readonly nextAllowedAt = new Map<string, number>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  check(key: string): RateCheckResult {
    const t = this.now();
    const until = this.nextAllowedAt.get(key) ?? 0;
    if (t < until) {
      return { allowed: false, retryAfterMs: until - t };
    }
    return { allowed: true, retryAfterMs: 0 };
  }

  consume(key: string, cooldownMs: number): RateCheckResult {
    const res = this.check(key);
    if (!res.allowed) return res;
    this.nextAllowedAt.set(key, this.now() + cooldownMs);
    this.pruneIfLarge();
    return { allowed: true, retryAfterMs: 0 };
  }

  private pruneIfLarge(): void {
    if (this.nextAllowedAt.size < 2000) return;
    const t = this.now();
    for (const [k, until] of this.nextAllowedAt) {
      if (t >= until) this.nextAllowedAt.delete(k);
    }
  }
}

/**
 * Sliding-window burst limiter for auth, lobby creation, and general socket spam protection.
 */
export class SlidingWindowLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  consume(key: string, maxRequests: number, windowMs: number): RateCheckResult {
    const t = this.now();
    const cutoff = t - windowMs;
    const list = (this.hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (list.length >= maxRequests) {
      const oldest = list[0];
      const retryAfterMs = Math.max(100, oldest + windowMs - t);
      this.hits.set(key, list);
      return { allowed: false, retryAfterMs };
    }

    list.push(t);
    this.hits.set(key, list);
    if (this.hits.size > 2000) {
      for (const [k, arr] of this.hits) {
        if (arr.length === 0 || arr[arr.length - 1] <= cutoff) {
          this.hits.delete(k);
        }
      }
    }
    return { allowed: true, retryAfterMs: 0 };
  }
}
