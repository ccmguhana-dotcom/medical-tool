/** Shared plumbing for the mock handlers: latency, session check, one-shot failure injection, error mapping. */
import { delay, HttpResponse } from 'msw';
import { getEnv } from '@/app/env';
import { MockHttpError } from './errors';
import { hasMockSession } from './session';

let failNext: { status: number; route: string | null } | null = null;
/** Dev/test hook: make the next protected request (optionally only to one route, e.g. "clinics") fail. */
export function failNextRequest(status: number | null, route: string | null = null): void {
  failNext = status === null ? null : { status, route };
}

export const errorResponse = (status: number, code: string, message: string, fieldErrors?: Record<string, string>) =>
  HttpResponse.json(fieldErrors && Object.keys(fieldErrors).length ? { code, message, fieldErrors } : { code, message }, { status });
export const unauthenticated = () => errorResponse(401, 'UNAUTHENTICATED', 'Sign in required.');
export const latency = () => delay(getEnv().mockLatencyMs);

/**
 * Runs a protected handler: needs a session, honours failNextRequest, and turns MockHttpError into the API error shape.
 * `route` names the endpoint family for failNextRequest: clinics | clinic | plans | plan | audit | action | check.
 */
export async function protectedRoute(route: string, respond: () => unknown | Promise<unknown>, status = 200): Promise<Response> {
  await latency();
  if (!hasMockSession()) return unauthenticated();
  if (failNext && (failNext.route === null || failNext.route === route)) {
    const { status: failure } = failNext;
    failNext = null;
    return errorResponse(failure, failure === 403 ? 'FORBIDDEN' : 'MOCK_FAILURE', 'Simulated failure from the development mock.');
  }
  try {
    const data = await respond();
    return data === undefined ? new HttpResponse(null, { status: 204 }) : HttpResponse.json(data as object, { status });
  } catch (e) {
    if (e instanceof MockHttpError) return errorResponse(e.status, e.code, e.message, e.fieldErrors);
    throw e;
  }
}
