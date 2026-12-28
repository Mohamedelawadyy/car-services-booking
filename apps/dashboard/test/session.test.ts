import { NextRequest } from 'next/server';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { GET, POST } from '@/app/api/[...path]/route';

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal('fetch', fetchMock));
afterEach(() => fetchMock.mockReset());

const json = (status: number, body: unknown) => Response.json(body, { status });
const params = { params: Promise.resolve({ path: ['work-orders', 'a/../b'] }) };
const request = (cookie: string, init?: { method?: string; headers?: Record<string, string> }) =>
  new NextRequest('https://dash.test/api/work-orders/x?branchId=1', {
    ...init,
    headers: { cookie, ...init?.headers },
  });

it('sends the token and never lets a path leave the API', async () => {
  fetchMock.mockResolvedValue(json(200, []));
  expect((await GET(request('access=good'), params)).status).toBe(200);
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe('http://localhost:3000/v1/work-orders/a%2F..%2Fb?branchId=1');
  expect(init?.headers).toMatchObject({ authorization: 'Bearer good' });
});

it('renews an ended session once for requests that arrive together', async () => {
  fetchMock.mockImplementation(async (url, init) => {
    if (String(url).endsWith('/refresh')) {
      return json(200, { accessToken: 'new', refreshToken: 'r2', expiresIn: 900 });
    }
    const { authorization } = (init?.headers ?? {}) as Record<string, string>;
    return authorization === 'Bearer new' ? json(200, []) : json(401, { code: 'token_expired' });
  });
  const answers = await Promise.all([
    GET(request('access=old; refresh=r1'), params),
    GET(request('refresh=r1'), params),
  ]);
  expect(answers.map((a) => a.status)).toEqual([200, 200]);
  expect(fetchMock.mock.calls.filter(([url]) => String(url).endsWith('/refresh'))).toHaveLength(1);
  expect(answers[0]!.cookies.get('refresh')).toMatchObject({
    value: 'r2',
    httpOnly: true,
    sameSite: 'strict',
    secure: true,
  });
});

it('ends the session when it cannot be renewed', async () => {
  fetchMock.mockResolvedValue(json(401, { code: 'session_ended' }));
  const answer = await GET(request('refresh=gone'), params);
  expect(answer.status).toBe(401);
  expect(answer.cookies.get('refresh')?.value).toBe('');
});

it('keeps the session when the API is down', async () => {
  fetchMock.mockRejectedValue(new Error('down'));
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const answer = await GET(request('refresh=r3'), params);
  expect(answer.status).toBe(502);
  expect(answer.cookies.get('refresh')).toBeUndefined();
});

it('takes changes only from its own pages', async () => {
  const headers = { 'sec-fetch-site': 'cross-site' };
  const answer = await POST(request('access=good', { method: 'POST', headers }), params);
  expect(answer.status).toBe(403);
  expect(fetchMock).not.toHaveBeenCalled();
});
