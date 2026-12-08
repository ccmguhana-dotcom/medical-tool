/**
 * DEVELOPMENT MOCK API (MSW). Same URLs and shapes the Spring Boot backend is expected to provide.
 * Endpoint names are PROPOSED until a backend contract exists (see README "Proposed API").
 */
import { http, HttpResponse } from 'msw';
import { getEnv } from '@/app/env';
import { isQuickFilter } from '@/features/clinics/filters';
import { queryClinics } from './clinicQuery';
import { errorResponse, latency, protectedRoute, unauthenticated } from './guard';
import { MockHttpError } from './errors';
import * as svc from './service';
import { endMockSession, hasMockSession, startMockSession } from './session';

export { failNextRequest } from './guard';

/** FICTIONAL development credentials. They exist only in this mock and are documented in the README. */
export const MOCK_LOGIN = { email: 'platform.admin@example.com', password: 'ConsoleDev#2026' } as const;
/** Signing in with this email makes the mock answer 503, to exercise the "server problem" message. */
export const MOCK_FAILING_EMAIL = 'server-error@example.com';

export const MOCK_USER = { id: 'u-platform-1', name: 'Platform Admin', email: MOCK_LOGIN.email, role: 'PLATFORM_ADMIN' } as const;

const jsonBody = async (request: Request) => (await request.json().catch(() => null)) as unknown;

function listClinics(q: string, show: string | null, plan: string | null) {
  const quick = show ?? 'all';
  if (!isQuickFilter(quick)) throw new MockHttpError(400, 'INVALID_FILTER', `Unknown "show" filter: ${quick}`);
  const all = svc.allClinicSummaries();
  return { items: queryClinics(all, { q, show: quick, plan: plan ?? 'all' }), total: all.length };
}

export function createHandlers() {
  const base = getEnv().apiBaseUrl;
  const id = (params: Record<string, unknown>) => String(params.id);

  return [
    http.post(`${base}/auth/login`, async ({ request }) => {
      await latency();
      const body = (await jsonBody(request)) as { email?: unknown; password?: unknown } | null;
      const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
      const password = typeof body?.password === 'string' ? body.password : '';
      if (email === MOCK_FAILING_EMAIL) return errorResponse(503, 'MOCK_UNAVAILABLE', 'Simulated server failure.');
      if (email !== MOCK_LOGIN.email || password !== MOCK_LOGIN.password) {
        return errorResponse(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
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

    /* ---- clinics ---- */
    http.get(`${base}/clinics`, ({ request }) =>
      protectedRoute('clinics', () => {
        const url = new URL(request.url);
        return listClinics('', url.searchParams.get('show'), url.searchParams.get('plan'));
      }),
    ),
    // Search text arrives in the body so a phone number never appears in a request URL.
    http.post(`${base}/clinics/search`, async ({ request }) => {
      const body = (await jsonBody(request)) as { q?: unknown; show?: unknown; plan?: unknown } | null;
      const text = (value: unknown) => (typeof value === 'string' ? value : null);
      return protectedRoute('clinics', () => listClinics(text(body?.q) ?? '', text(body?.show), text(body?.plan)));
    }),
    http.post(`${base}/clinics`, async ({ request }) => {
      const body = await jsonBody(request);
      return protectedRoute('action', () => svc.onboardClinic(body), 201);
    }),
    http.post(`${base}/clinics/duplicate-check`, async ({ request }) => {
      const body = await jsonBody(request);
      return protectedRoute('check', () => svc.checkDuplicates(body));
    }),
    http.post(`${base}/clinics/admin-identity-check`, async ({ request }) => {
      const body = await jsonBody(request);
      return protectedRoute('check', () => svc.checkAdminIdentity(body));
    }),
    http.get(`${base}/clinics/:id`, ({ params }) => protectedRoute('clinic', () => svc.getClinicDetail(id(params)))),
    http.post(`${base}/clinics/:id/renewal`, async ({ params, request }) => {
      const body = await jsonBody(request);
      return protectedRoute('action', () => svc.renewClinic(id(params), body));
    }),
    http.put(`${base}/clinics/:id/plan`, async ({ params, request }) => {
      const body = await jsonBody(request);
      return protectedRoute('action', () => svc.changePlan(id(params), body));
    }),
    http.put(`${base}/clinics/:id/suspension`, async ({ params, request }) => {
      const body = await jsonBody(request);
      return protectedRoute('action', () => svc.setSuspension(id(params), body));
    }),
    http.put(`${base}/clinics/:id/grace`, async ({ params, request }) => {
      const body = await jsonBody(request);
      return protectedRoute('action', () => svc.saveGrace(id(params), body));
    }),
    http.post(`${base}/clinics/:id/top-ups`, async ({ params, request }) => {
      const body = await jsonBody(request);
      return protectedRoute('action', () => svc.addTopUp(id(params), body), 201);
    }),
    http.put(`${base}/clinics/:id/overrides`, async ({ params, request }) => {
      const body = await jsonBody(request);
      return protectedRoute('action', () => svc.saveAllowances(id(params), body));
    }),
    http.post(`${base}/clinics/:id/admin/resend-invite`, ({ params }) => protectedRoute('action', () => svc.resendInvite(id(params)))),
    http.post(`${base}/clinics/:id/admin/reset-access`, ({ params }) => protectedRoute('action', () => svc.resetAdminAccess(id(params)))),

    /* ---- plans ---- */
    http.get(`${base}/plans`, () => protectedRoute('plans', () => ({ items: svc.listPlans() }))),
    http.get(`${base}/plans/:id`, ({ params }) => protectedRoute('plan', () => svc.getPlan(id(params)))),
    http.post(`${base}/plans`, async ({ request }) => {
      const body = await jsonBody(request);
      return protectedRoute('action', () => svc.createPlan(body), 201);
    }),
    http.put(`${base}/plans/:id`, async ({ params, request }) => {
      const body = await jsonBody(request);
      return protectedRoute('action', () => svc.updatePlan(id(params), body));
    }),

    /* ---- audit ---- */
    http.get(`${base}/audit`, ({ request }) =>
      protectedRoute('audit', () => {
        const q = new URL(request.url).searchParams;
        const page = Math.max(1, Math.trunc(Number(q.get('page'))) || 1);
        const pageSize = Math.min(100, Math.max(1, Math.trunc(Number(q.get('pageSize'))) || 10));
        return svc.queryAudit({ clinicId: q.get('clinicId'), platformOnly: q.get('platformOnly') === 'true', page, pageSize });
      }),
    ),
  ];
}
