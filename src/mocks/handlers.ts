/**
 * DEVELOPMENT MOCK API (MSW). Same URLs and shapes the Spring Boot backend is expected to provide.
 * Endpoint names are PROPOSED until a backend contract exists.
 */
import { delay, http, HttpResponse } from 'msw';
import { getEnv } from '@/app/env';
import { isQuickFilter } from '@/features/clinics/filters';
import { allClinicSummaries, listPlans } from './data';
import { queryClinics } from './clinicQuery';
import { endMockSession, hasMockSession, startMockSession } from './session';

/** FICTIONAL development credentials. They exist only in this mock and are documented in the README. */
export const MOCK_LOGIN = { email: 'platform.admin@example.com', password: 'ConsoleDev#2026' } as const;
/** Signing in with this email makes the mock answer 503, to exercise the "server problem" message. */
export const MOCK_FAILING_EMAIL = 'server-error@example.com';

export const MOCK_USER = { id: 'u-platform-1', name: 'Platform Admin', email: MOCK_LOGIN.email, role: 'PLATFORM_ADMIN' } as const;

let failNext: { status: number; route: string | null } | null = null;
/** Dev/test hook: make the next protected request (optionally only to one route, e.g. "clinics") fail. */
export function failNextRequest(status: number | null, route: string | null = null): void {
  failNext = status === null ? null : { status, route };
}

const error = (status: number, code: string, message: string) => HttpResponse.json({ code, message }, { status });
const unauthenticated = () => error(401, 'UNAUTHENTICATED', 'Sign in required.');

export function createHandlers() {
  const base = getEnv().apiBaseUrl;
  const latency = () => delay(getEnv().mockLatencyMs);

  /** Runs a protected handler: needs a session, honours failNextRequest. */
  const protectedRoute = async (route: string, respond: () => Response): Promise<Response> => {
    await latency();
    if (!hasMockSession()) return unauthenticated();
    if (failNext && (failNext.route === null || failNext.route === route)) {
      const { status } = failNext;
      failNext = null;
      return error(status, status === 403 ? 'FORBIDDEN' : 'MOCK_FAILURE', 'Simulated failure from the development mock.');
    }
    return respond();
  };

  return [
    http.post(`${base}/auth/login`, async ({ request }) => {
      await latency();
      const body = (await request.json().catch(() => null)) as { email?: unknown; password?: unknown } | null;
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body?.password === 'string' ? body.password : '';
      if (email === MOCK_FAILING_EMAIL) return error(503, 'MOCK_UNAVAILABLE', 'Simulated server failure.');
      if (email !== MOCK_LOGIN.email || password !== MOCK_LOGIN.password) {
        return error(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
      }
      startMockSession();
      return HttpResponse.json({ user: MOCK_USER });
    }),

    http.get(`${base}/auth/session`, async () => {
      await latency();
      return hasMockSession() ? HttpResponse.json({ user: MOCK_USER }) : unauthenticated();
    }),

    http.post(`${base}/auth/logout`, async () => {
      await latency();
      endMockSession();
      return new HttpResponse(null, { status: 204 });
    }),

    http.get(`${base}/clinics`, ({ request }) =>
      protectedRoute('clinics', () => {
        const url = new URL(request.url);
        const show = url.searchParams.get('show') ?? 'all';
        if (!isQuickFilter(show)) return error(400, 'INVALID_FILTER', `Unknown "show" filter: ${show}`);
        const all = allClinicSummaries();
        const items = queryClinics(all, { q: url.searchParams.get('q') ?? '', show, plan: url.searchParams.get('plan') ?? 'all' });
        return HttpResponse.json({ items, total: all.length });
      }),
    ),

    http.get(`${base}/clinics/:id`, ({ params }) =>
      protectedRoute('clinic', () => {
        const found = allClinicSummaries().find((c) => c.id === params.id);
        return found ? HttpResponse.json(found) : error(404, 'CLINIC_NOT_FOUND', 'Clinic not found.');
      }),
    ),

    http.get(`${base}/plans`, () =>
      protectedRoute('plans', () => HttpResponse.json({ items: listPlans().map((p) => ({ id: p.id, name: p.name, active: p.active })) })),
    ),
  ];
}
