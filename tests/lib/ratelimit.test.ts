// @vitest-environment node
import type { Ratelimit } from '@upstash/ratelimit';
import { describe, expect, it, vi } from 'vitest';
import { checkRateLimit } from '@/lib/ratelimit';

vi.mock('@upstash/redis');

function fakeLimiter(limit: () => Promise<unknown>): Ratelimit {
  return { limit: vi.fn(limit) } as unknown as Ratelimit;
}

const allowed = { success: true, limit: 10, remaining: 9, reset: 1000, pending: Promise.resolve() };
const blocked = {
  success: false,
  limit: 10,
  remaining: 0,
  reset: 2000,
  pending: Promise.resolve(),
};
const timedOut = { ...allowed, reason: 'timeout' };

describe('checkRateLimit', () => {
  it('returns null when the request is allowed', async () => {
    expect(
      await checkRateLimit(
        fakeLimiter(async () => allowed),
        '1.2.3.4'
      )
    ).toBeNull();
  });

  it('returns the limit details when the request is blocked', async () => {
    expect(
      await checkRateLimit(
        fakeLimiter(async () => blocked),
        '1.2.3.4'
      )
    ).toEqual({
      success: false,
      limit: 10,
      remaining: 0,
      reset: 2000,
    });
  });

  it('allows the request when Redis fails by default', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const limiter = fakeLimiter(async () => {
      throw new Error('connection refused');
    });
    expect(await checkRateLimit(limiter, '1.2.3.4')).toBeNull();
  });

  it('allows the request when Redis times out by default', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(
      await checkRateLimit(
        fakeLimiter(async () => timedOut),
        '1.2.3.4'
      )
    ).toBeNull();
  });

  it('reports the limiter as unavailable when Redis fails and failClosed is set', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const limiter = fakeLimiter(async () => {
      throw new Error('connection refused');
    });
    const result = await checkRateLimit(limiter, '1.2.3.4', 'test', { failClosed: true });
    expect(result).toMatchObject({ success: false, unavailable: true });
  });

  it('reports the limiter as unavailable when Redis times out and failClosed is set', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const result = await checkRateLimit(
      fakeLimiter(async () => timedOut),
      '1.2.3.4',
      'test',
      {
        failClosed: true,
      }
    );
    expect(result).toMatchObject({ success: false, unavailable: true });
  });

  it('still returns null for allowed requests when failClosed is set', async () => {
    const result = await checkRateLimit(
      fakeLimiter(async () => allowed),
      '1.2.3.4',
      'test',
      {
        failClosed: true,
      }
    );
    expect(result).toBeNull();
  });
});
