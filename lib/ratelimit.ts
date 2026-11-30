import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

// Initialize Redis client
const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL!,
  token: process.env.UPSTASH_REDIS_REST_TOKEN!,
  enableTelemetry: false,
});

// Options shared by every limiter
const limiterDefaults = {
  redis,
  analytics: true,
  enableTelemetry: false,
};

// Rate limiter for /api/grade endpoint
// 20 requests per hour + 50 requests per day (dual limits)
export const gradeRateLimiter = {
  hourly: new Ratelimit({
    ...limiterDefaults,
    limiter: Ratelimit.slidingWindow(20, '1 h'),
    prefix: 'ratelimit:grade:hourly',
  }),
  daily: new Ratelimit({
    ...limiterDefaults,
    limiter: Ratelimit.slidingWindow(50, '24 h'),
    prefix: 'ratelimit:grade:daily',
  }),
};

// Rate limiter for /api/history endpoint
// 30 requests per minute
export const historyRateLimiter = new Ratelimit({
  ...limiterDefaults,
  limiter: Ratelimit.slidingWindow(30, '1 m'),
  prefix: 'ratelimit:history',
});

// Rate limiter for /api/session endpoint
// 100 requests per day
export const sessionRateLimiter = new Ratelimit({
  ...limiterDefaults,
  limiter: Ratelimit.slidingWindow(100, '24 h'),
  prefix: 'ratelimit:session',
});

// Rate limiter for /api/admin/auth endpoint (login attempts)
// 10 attempts per minute per IP
export const adminAuthRateLimiter = new Ratelimit({
  ...limiterDefaults,
  limiter: Ratelimit.slidingWindow(10, '1 m'),
  prefix: 'ratelimit:admin:auth',
});

// Rate limiter for /api/admin/* endpoints (general admin operations)
// 100 requests per minute (relaxed for admin use)
export const adminRateLimiter = new Ratelimit({
  ...limiterDefaults,
  limiter: Ratelimit.slidingWindow(100, '1 m'),
  prefix: 'ratelimit:admin',
});

// Rate limiter for /api/match/create endpoint
// 10 matches per hour per user
export const matchCreateRateLimiter = new Ratelimit({
  ...limiterDefaults,
  limiter: Ratelimit.slidingWindow(10, '1 h'),
  prefix: 'ratelimit:match:create',
});

// Rate limiter for /api/match/* endpoints (general match operations)
// 60 requests per minute
export const matchRateLimiter = new Ratelimit({
  ...limiterDefaults,
  limiter: Ratelimit.slidingWindow(60, '1 m'),
  prefix: 'ratelimit:match',
});

// Helper to extract IP address from request
export function getClientIp(request: Request): string {
  // Try x-forwarded-for first (Vercel sets this)
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    // x-forwarded-for can contain multiple IPs, take the first one
    return forwardedFor.split(',')[0].trim();
  }

  // Fallback to x-real-ip
  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp;
  }

  // Last resort (should rarely happen on Vercel)
  return 'unknown';
}

type RateLimitResult = {
  success: boolean;
  limit: number;
  remaining: number;
  reset: number;
  unavailable?: boolean;
};

// Returned when Redis cannot be reached and the caller asked to fail closed
const UNAVAILABLE_RESULT: RateLimitResult = {
  success: false,
  limit: 0,
  remaining: 0,
  reset: 0,
  unavailable: true,
};

// Helper to check rate limit and return appropriate response.
// By default requests are allowed through when Redis is down; pass failClosed to reject them.
export async function checkRateLimit(
  limiter: Ratelimit,
  identifier: string,
  limitName: string = 'rate limit',
  { failClosed = false }: { failClosed?: boolean } = {}
): Promise<RateLimitResult | null> {
  try {
    const result = await limiter.limit(identifier);

    // The limiter allows the request itself when Redis does not answer in time
    if (result.reason === 'timeout') {
      console.error(`Rate limit check timed out (${limitName})`);
      return failClosed ? UNAVAILABLE_RESULT : null;
    }

    if (!result.success) {
      return {
        success: false,
        limit: result.limit,
        remaining: result.remaining,
        reset: result.reset,
      };
    }

    return null; // No rate limit hit
  } catch (error) {
    console.error(`Rate limit check error (${limitName}):`, error);
    return failClosed ? UNAVAILABLE_RESULT : null;
  }
}
