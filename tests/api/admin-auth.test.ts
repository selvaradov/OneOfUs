// @vitest-environment node
import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/admin/auth/route';
import { checkRateLimit } from '@/lib/ratelimit';
import { verifyAdminPassword } from '@/lib/admin-auth';

vi.mock('@/lib/ratelimit', () => ({
  adminAuthRateLimiter: {},
  getClientIp: () => '1.2.3.4',
  checkRateLimit: vi.fn(),
}));

vi.mock('@/lib/admin-auth', () => ({
  verifyAdminPassword: vi.fn(),
  generateSessionToken: () => 'session-token',
}));

function loginRequest(password: string) {
  return new NextRequest('http://localhost/api/admin/auth', {
    method: 'POST',
    body: JSON.stringify({ password }),
  });
}

describe('POST /api/admin/auth', () => {
  beforeEach(() => {
    vi.stubEnv('ADMIN_DASHBOARD_PASSWORD', 'configured');
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.mocked(checkRateLimit).mockReset();
    vi.mocked(verifyAdminPassword).mockReset();
  });

  it('asks the limiter to fail closed', async () => {
    vi.mocked(checkRateLimit).mockResolvedValue(null);
    vi.mocked(verifyAdminPassword).mockReturnValue(true);
    await POST(loginRequest('secret'));
    expect(checkRateLimit).toHaveBeenCalledWith({}, '1.2.3.4', 'admin auth', { failClosed: true });
  });

  it('refuses logins with 503 when the limiter is unavailable', async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({
      success: false,
      limit: 0,
      remaining: 0,
      reset: 0,
      unavailable: true,
    });
    const response = await POST(loginRequest('secret'));
    expect(response.status).toBe(503);
    expect(response.headers.get('Retry-After')).toBe('60');
    expect(verifyAdminPassword).not.toHaveBeenCalled();
  });

  it('returns 429 when the IP is over the limit', async () => {
    vi.mocked(checkRateLimit).mockResolvedValue({
      success: false,
      limit: 10,
      remaining: 0,
      reset: Date.now() + 30_000,
    });
    const response = await POST(loginRequest('secret'));
    expect(response.status).toBe(429);
    expect(verifyAdminPassword).not.toHaveBeenCalled();
  });

  it('returns 401 for a wrong password', async () => {
    vi.mocked(checkRateLimit).mockResolvedValue(null);
    vi.mocked(verifyAdminPassword).mockReturnValue(false);
    const response = await POST(loginRequest('wrong'));
    expect(response.status).toBe(401);
  });

  it('returns a token for the right password', async () => {
    vi.mocked(checkRateLimit).mockResolvedValue(null);
    vi.mocked(verifyAdminPassword).mockReturnValue(true);
    const response = await POST(loginRequest('secret'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true, token: 'session-token' });
  });
});
