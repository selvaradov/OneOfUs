import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import AdminDashboard from '@/app/admin/page';
import { stubFetch } from '../fetch-stub';

const emptySessions = { body: { success: true, sessions: [], pagination: { total: 0 } } };

describe('admin page', () => {
  it('shows the login form when there is no stored token', () => {
    stubFetch({});
    render(<AdminDashboard />);
    expect(screen.getByRole('heading', { name: 'Admin Login' })).toBeInTheDocument();
  });

  it('shows the dashboard when a token is stored', async () => {
    sessionStorage.setItem('admin_token', 'stored');
    const fetchMock = stubFetch({
      '/api/admin/analytics': { body: { success: false } },
      '/api/admin/sessions': emptySessions,
      '/api/admin/prompt-ids': { body: { success: true, promptIds: [] } },
    });
    render(<AdminDashboard />);
    expect(screen.getByRole('heading', { name: 'Admin Dashboard' })).toBeInTheDocument();
    await screen.findByText('No sessions found matching the filters.');
    const sessionsCall = fetchMock.mock.calls.find(([url]) =>
      String(url).startsWith('/api/admin/sessions')
    );
    expect(sessionsCall?.[1]).toMatchObject({ headers: { Authorization: 'Bearer stored' } });
  });

  it('returns to the login form and clears the token after a 401', async () => {
    sessionStorage.setItem('admin_token', 'expired');
    stubFetch({
      '/api/admin/analytics': { status: 401, body: { success: false } },
      '/api/admin/sessions': emptySessions,
      '/api/admin/prompt-ids': { body: { success: true, promptIds: [] } },
    });
    render(<AdminDashboard />);
    await screen.findByRole('heading', { name: 'Admin Login' });
    expect(sessionStorage.getItem('admin_token')).toBeNull();
  });

  it('opens the dashboard after a successful login', async () => {
    stubFetch({
      '/api/admin/auth': { body: { success: true, token: 'new-token' } },
      '/api/admin/analytics': { body: { success: false } },
      '/api/admin/sessions': emptySessions,
      '/api/admin/prompt-ids': { body: { success: true, promptIds: [] } },
    });
    render(<AdminDashboard />);
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret' } });
    fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    await screen.findByRole('heading', { name: 'Admin Dashboard' });
    expect(sessionStorage.getItem('admin_token')).toBe('new-token');
  });
});
