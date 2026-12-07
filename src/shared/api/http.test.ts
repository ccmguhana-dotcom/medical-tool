import { http, HttpResponse } from 'msw';
import { z } from 'zod';
import { server } from '@/mocks/server';
import { setUnauthenticatedHandler } from './authEvents';
import { ApiError } from './errors';
import { request } from './http';

const url = (p: string) => `http://localhost:3000/api${p}`;
const schema = z.object({ ok: z.boolean() });

describe('typed fetch client', () => {
  afterEach(() => {
    setUnauthenticatedHandler(null);
    document.cookie = 'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  });

  it('parses a valid response with the Zod schema', async () => {
    server.use(http.get(url('/ping'), () => HttpResponse.json({ ok: true })));
    await expect(request('/ping', schema)).resolves.toEqual({ ok: true });
  });

  it('reports a contract error when the response shape is wrong', async () => {
    server.use(http.get(url('/ping'), () => HttpResponse.json({ ok: 'yes' })));
    await expect(request('/ping', schema)).rejects.toMatchObject({ kind: 'contract' });
  });

  it('distinguishes 401 (unauthenticated) from 403 (forbidden)', async () => {
    const onUnauth = vi.fn();
    setUnauthenticatedHandler(onUnauth);
    server.use(http.get(url('/a'), () => HttpResponse.json({ code: 'UNAUTHENTICATED' }, { status: 401 })), http.get(url('/b'), () => HttpResponse.json({ code: 'FORBIDDEN' }, { status: 403 })));

    await expect(request('/a', schema)).rejects.toMatchObject({ kind: 'unauthenticated', status: 401 });
    expect(onUnauth).toHaveBeenCalledTimes(1);

    await expect(request('/b', schema)).rejects.toMatchObject({ kind: 'forbidden', status: 403 });
    expect(onUnauth).toHaveBeenCalledTimes(1); // 403 does not end the session
  });

  it('does not signal session expiry when the caller opts out (login/session calls)', async () => {
    const onUnauth = vi.fn();
    setUnauthenticatedHandler(onUnauth);
    server.use(http.get(url('/a'), () => HttpResponse.json({}, { status: 401 })));
    await expect(request('/a', schema, { handleUnauthenticated: false })).rejects.toBeInstanceOf(ApiError);
    expect(onUnauth).not.toHaveBeenCalled();
  });

  it('maps network failures and server errors', async () => {
    server.use(http.get(url('/down'), () => HttpResponse.error()), http.get(url('/boom'), () => HttpResponse.json({ message: 'x' }, { status: 500 })));
    await expect(request('/down', schema)).rejects.toMatchObject({ kind: 'network' });
    await expect(request('/boom', schema)).rejects.toMatchObject({ kind: 'server', status: 500 });
  });

  it('sends the CSRF header on state-changing requests only, and never on GET', async () => {
    document.cookie = 'XSRF-TOKEN=abc123';
    const seen: Record<string, string | null> = {};
    server.use(
      http.get(url('/g'), ({ request: r }) => {
        seen.get = r.headers.get('X-XSRF-TOKEN');
        return HttpResponse.json({ ok: true });
      }),
      http.post(url('/p'), ({ request: r }) => {
        seen.post = r.headers.get('X-XSRF-TOKEN');
        return HttpResponse.json({ ok: true });
      }),
    );
    await request('/g', schema);
    await request('/p', schema, { method: 'POST', body: { a: 1 } });
    expect(seen).toEqual({ get: null, post: 'abc123' });
  });

  it('keeps search text in the query string but drops empty values', async () => {
    let seen = '';
    server.use(
      http.get(url('/s'), ({ request: r }) => {
        seen = new URL(r.url).search;
        return HttpResponse.json({ ok: true });
      }),
    );
    await request('/s', schema, { query: { q: 'erode', show: undefined, plan: '' } });
    expect(seen).toBe('?q=erode');
  });
});
