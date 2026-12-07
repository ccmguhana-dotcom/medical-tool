/** Thrown inside mock business logic; the handlers turn it into the JSON error shape the real API is expected to use. */
export class MockHttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fieldErrors: Record<string, string> = {},
  ) {
    super(message);
  }
}

export const invalid = (fieldErrors: Record<string, string>, message = 'Please correct the highlighted fields.') =>
  new MockHttpError(400, 'VALIDATION_FAILED', message, fieldErrors);
export const conflict = (fieldErrors: Record<string, string>, message: string) => new MockHttpError(409, 'CONFLICT', message, fieldErrors);
export const notFound = (what: string) => new MockHttpError(404, 'NOT_FOUND', `${what} not found.`);
