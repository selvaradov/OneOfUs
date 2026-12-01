import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { clearAdminToken, getAdminToken, setAdminToken, useAdminToken } from '@/lib/admin-token';

describe('admin token store', () => {
  it('reads, writes and clears the token in sessionStorage', () => {
    expect(getAdminToken()).toBeNull();
    setAdminToken('abc');
    expect(sessionStorage.getItem('admin_token')).toBe('abc');
    expect(getAdminToken()).toBe('abc');
    clearAdminToken();
    expect(getAdminToken()).toBeNull();
  });

  it('starts from a token already in sessionStorage', () => {
    sessionStorage.setItem('admin_token', 'stored');
    const { result } = renderHook(() => useAdminToken());
    expect(result.current).toBe('stored');
  });

  it('updates subscribed components when the token changes', () => {
    const { result } = renderHook(() => useAdminToken());
    expect(result.current).toBeNull();
    act(() => setAdminToken('fresh'));
    expect(result.current).toBe('fresh');
    act(() => clearAdminToken());
    expect(result.current).toBeNull();
  });
});
