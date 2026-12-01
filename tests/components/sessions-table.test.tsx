import { render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SessionsTable from '@/components/admin/SessionsTable';
import { AdminGameSession } from '@/lib/types';
import { stubFetch } from '../fetch-stub';

function session(id: string, ip: string): AdminGameSession {
  return {
    id,
    user_id: 'user',
    created_at: '2026-11-01T10:00:00Z',
    completed_at: '2026-11-01T10:05:00Z',
    prompt_id: 'p1',
    prompt_scenario: 'Scenario',
    prompt_category: 'tweet',
    position_assigned: 'centre',
    user_response: 'Response',
    char_count: 8,
    detected: false,
    score: 50,
    feedback: '',
    rubric_understanding: 5,
    rubric_authenticity: 5,
    rubric_execution: 5,
    ai_comparison_response: '',
    ip_address: ip,
    user_agent: 'test',
    duration_seconds: 300,
  } as AdminGameSession;
}

const geolocations = {
  '1.1.1.1': {
    city: 'Leeds',
    country: 'United Kingdom',
    countryCode: 'GB',
    region: '',
    lat: 0,
    lon: 0,
  },
  '2.2.2.2': {
    city: 'Boston',
    country: 'United States',
    countryCode: 'US',
    region: '',
    lat: 0,
    lon: 0,
  },
};

function requestedIps(fetchMock: ReturnType<typeof stubFetch>) {
  return fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)).ips);
}

describe('SessionsTable geolocation', () => {
  it('looks up each distinct IP once and shows the location', async () => {
    const fetchMock = stubFetch({
      '/api/admin/geolocation': { body: { success: true, geolocations } },
    });
    const sessions = [session('a', '1.1.1.1'), session('b', '1.1.1.1'), session('c', 'unknown')];
    render(<SessionsTable sessions={sessions} token="t" sortBy="created_at" sortOrder="DESC" />);
    expect(await screen.findAllByText('Leeds, United Kingdom')).toHaveLength(2);
    expect(requestedIps(fetchMock)).toEqual([['1.1.1.1']]);
  });

  it('only requests new IPs when the sessions change', async () => {
    const fetchMock = stubFetch({
      '/api/admin/geolocation': { body: { success: true, geolocations } },
    });
    const props = { token: 't', sortBy: 'created_at', sortOrder: 'DESC' } as const;
    const { rerender } = render(<SessionsTable {...props} sessions={[session('a', '1.1.1.1')]} />);
    await screen.findByText('Leeds, United Kingdom');

    rerender(
      <SessionsTable {...props} sessions={[session('a', '1.1.1.1'), session('b', '2.2.2.2')]} />
    );
    await screen.findByText('Boston, United States');
    // Earlier results are kept when the second response arrives
    expect(screen.getByText('Leeds, United Kingdom')).toBeInTheDocument();
    expect(requestedIps(fetchMock)).toEqual([['1.1.1.1'], ['2.2.2.2']]);
  });

  it('retries a failed lookup when the sessions change', async () => {
    let calls = 0;
    const fetchMock = stubFetch({
      '/api/admin/geolocation': () =>
        ++calls === 1 ? { status: 500, body: {} } : { body: { success: true, geolocations } },
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const props = { token: 't', sortBy: 'created_at', sortOrder: 'DESC' } as const;
    const { rerender } = render(<SessionsTable {...props} sessions={[session('a', '1.1.1.1')]} />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    rerender(<SessionsTable {...props} sessions={[session('a', '1.1.1.1')]} />);
    await screen.findByText('Leeds, United Kingdom');
    expect(requestedIps(fetchMock)).toEqual([['1.1.1.1'], ['1.1.1.1']]);
  });
});
