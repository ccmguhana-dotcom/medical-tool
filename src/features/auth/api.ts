import { isApiError } from '@/shared/api/errors';
import { request } from '@/shared/api/http';
import { sessionResponseSchema, type LoginValues, type SessionUser } from './schemas';

/** PROPOSED: POST /auth/login  { email, password } -> sets HttpOnly session cookie, returns { user } */
export async function login(values: LoginValues): Promise<SessionUser> {
  const res = await request('/auth/login', sessionResponseSchema, {
    method: 'POST',
    body: { email: values.email.trim(), password: values.password },
    handleUnauthenticated: false,
  });
  return res.user;
}

/** PROPOSED: GET /auth/session -> { user } or 401. A 401 here just means "not signed in". */
export async function fetchSession(signal?: AbortSignal): Promise<SessionUser | null> {
  try {
    const res = await request('/auth/session', sessionResponseSchema, { signal, handleUnauthenticated: false });
    return res.user;
  } catch (error) {
    if (isApiError(error) && error.kind === 'unauthenticated') return null;
    throw error;
  }
}

/** PROPOSED: POST /auth/logout -> 204, clears the session cookie. */
export async function logout(): Promise<void> {
  try {
    await request('/auth/logout', null, { method: 'POST', handleUnauthenticated: false });
  } catch (error) {
    if (isApiError(error) && error.kind === 'unauthenticated') return; // already signed out
    throw error;
  }
}
