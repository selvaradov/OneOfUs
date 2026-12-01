import { vi } from 'vitest';

type Reply = { status?: number; body: unknown };

// Replaces fetch with canned JSON replies keyed by URL path. Unknown paths get a 404.
export function stubFetch(routes: Record<string, Reply | (() => Reply)>) {
  const fetchMock = vi.fn<typeof fetch>(async (input) => {
    const path = new URL(String(input), 'http://localhost').pathname;
    const route = routes[path];
    const reply = typeof route === 'function' ? route() : (route ?? { status: 404, body: {} });
    return new Response(JSON.stringify(reply.body), { status: reply.status ?? 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
