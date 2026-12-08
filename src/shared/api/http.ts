import type { z } from 'zod';
import { getEnv } from '@/app/env';
import { notifyUnauthenticated } from './authEvents';
import { ApiError, kindFromStatus } from './errors';

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface RequestOptions {
  method?: Method;
  /** JSON body. Never put passwords, tokens or personal data in `query`. */
  body?: unknown;
  /** Non-sensitive filters only (enums, ids, page numbers); search text goes in a POST body. Empty values are dropped. */
  query?: Record<string, string | number | undefined | null>;
  signal?: AbortSignal;
  /**
   * Default true: a 401 means the session ended, so the auth layer is told.
   * Pass false for the login/session/logout calls, where 401 is an expected answer.
   */
  handleUnauthenticated?: boolean;
}

const SAFE_METHODS = new Set<Method>(['GET']);
const CSRF_COOKIE = 'XSRF-TOKEN';
const CSRF_HEADER = 'X-XSRF-TOKEN';

function readCookie(name: string): string | null {
  for (const part of document.cookie.split('; ')) {
    const eq = part.indexOf('=');
    if (eq > 0 && part.slice(0, eq) === name) return decodeURIComponent(part.slice(eq + 1));
  }
  return null;
}

function buildUrl(path: string, query: RequestOptions['query']): string {
  const base = getEnv().apiBaseUrl;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  const qs = params.toString();
  return `${base}${path}${qs ? `?${qs}` : ''}`;
}

async function toApiError(response: Response): Promise<ApiError> {
  let code = 'HTTP_ERROR';
  let message = `Request failed (${response.status}).`;
  const fieldErrors: Record<string, string> = {};
  try {
    const data: unknown = await response.json();
    if (data && typeof data === 'object') {
      const record = data as Record<string, unknown>;
      if (typeof record.code === 'string') code = record.code;
      if (typeof record.message === 'string') message = record.message;
      if (record.fieldErrors && typeof record.fieldErrors === 'object') {
        for (const [field, text] of Object.entries(record.fieldErrors)) if (typeof text === 'string') fieldErrors[field] = text;
      }
    }
  } catch {
    /* body was not JSON; keep the generic message */
  }
  return new ApiError({ status: response.status, code, message, kind: kindFromStatus(response.status), fieldErrors });
}

/**
 * The single typed fetch client used by mock and real mode alike.
 * Session = HttpOnly cookie set by the server (never readable here), so requests use `credentials: 'include'`.
 * State-changing requests send the CSRF token (double-submit cookie pattern) when the server provides one.
 */
export async function request<T>(path: string, schema: z.ZodType<T> | null, options: RequestOptions = {}): Promise<T> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (!SAFE_METHODS.has(method)) {
    const token = readCookie(CSRF_COOKIE);
    if (token) headers[CSRF_HEADER] = token;
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, options.query), {
      method,
      headers,
      credentials: 'include',
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause;
    throw new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'Network request failed.', kind: 'network' });
  }

  if (!response.ok) {
    const error = await toApiError(response);
    if (error.kind === 'unauthenticated' && options.handleUnauthenticated !== false) notifyUnauthenticated();
    throw error;
  }

  if (!schema) return undefined as T;
  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new ApiError({ status: response.status, code: 'BAD_RESPONSE', message: 'Response was not JSON.', kind: 'contract' });
  }
  const parsed = schema.safeParse(data);
  if (!parsed.success) {
    throw new ApiError({ status: response.status, code: 'CONTRACT_MISMATCH', message: 'Response did not match the expected shape.', kind: 'contract' });
  }
  return parsed.data;
}
