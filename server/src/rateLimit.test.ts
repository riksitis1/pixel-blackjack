import { describe, expect, it } from 'vitest';
import { AuthStore } from './auth.js';
import { CooldownLimiter, SlidingWindowLimiter } from './rateLimit.js';

describe('Rate limiters', () => {
  it('enforces cooldowns and allows again once elapsed', () => {
    let clock = 1000;
    const limiter = new CooldownLimiter(() => clock);

    expect(limiter.consume('ask:a:b', 20_000).allowed).toBe(true);
    const blocked = limiter.consume('ask:a:b', 20_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterMs).toBe(20_000);

    clock += 20_000;
    expect(limiter.consume('ask:a:b', 20_000).allowed).toBe(true);
  });

  it('enforces sliding window burst limits', () => {
    let clock = 5000;
    const limiter = new SlidingWindowLimiter(() => clock);

    expect(limiter.consume('k', 2, 10_000).allowed).toBe(true);
    expect(limiter.consume('k', 2, 10_000).allowed).toBe(true);
    expect(limiter.consume('k', 2, 10_000).allowed).toBe(false);

    clock += 10_001;
    expect(limiter.consume('k', 2, 10_000).allowed).toBe(true);
  });
});

describe('In-memory auth store', () => {
  it('registers on first login, verifies password on repeat, and resumes token', () => {
    const auth = new AuthStore();
    const reg = auth.loginOrRegister('Riko', 'secret123', 'cyber');
    expect(reg.ok).toBe(true);
    expect(reg.data?.avatar).toBe('cyber');

    const badPw = auth.loginOrRegister('riko', 'wrongpw');
    expect(badPw.ok).toBe(false);

    const okLogin = auth.loginOrRegister('RIKO', 'secret123');
    expect(okLogin.ok).toBe(true);
    expect(okLogin.data?.userId).toBe(reg.data?.userId);

    const resumed = auth.resume(okLogin.data!.token);
    expect(resumed.ok).toBe(true);
    expect(resumed.data?.username).toBe('Riko');
  });
});
