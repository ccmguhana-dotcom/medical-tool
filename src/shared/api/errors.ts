export type ApiErrorKind =
  | 'network'
  | 'unauthenticated'
  | 'forbidden'
  | 'notFound'
  | 'validation'
  | 'server'
  | 'contract'
  | 'unknown';

export class ApiError extends Error {
  override name = 'ApiError';
  readonly status: number;
  readonly code: string;
  readonly kind: ApiErrorKind;
  /** Per-field messages from a 400/409/422 answer, keyed by request field path (e.g. "admin.email"). */
  readonly fieldErrors: Record<string, string>;

  constructor(init: { status: number; code: string; message: string; kind: ApiErrorKind; fieldErrors?: Record<string, string> }) {
    super(init.message);
    this.status = init.status;
    this.code = init.code;
    this.kind = init.kind;
    this.fieldErrors = init.fieldErrors ?? {};
  }
}

export function kindFromStatus(status: number): ApiErrorKind {
  if (status === 401) return 'unauthenticated';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 400 || status === 409 || status === 422) return 'validation';
  if (status >= 500) return 'server';
  return 'unknown';
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

/** Short, user-facing wording. Screens may override for specific cases (e.g. login). */
export function describeError(error: unknown): string {
  if (!isApiError(error)) return 'Something went wrong. Please try again.';
  switch (error.kind) {
    case 'network':
      return 'Cannot reach the server. Check your connection and try again.';
    case 'forbidden':
      return 'You do not have permission to view this.';
    case 'notFound':
      return 'This item was not found.';
    case 'server':
      return 'The server had a problem. Please try again in a moment.';
    case 'contract':
      return 'The server sent a response this app does not understand.';
    case 'unauthenticated':
      return 'Your session has ended. Please sign in again.';
    default:
      return error.message || 'Something went wrong. Please try again.';
  }
}
