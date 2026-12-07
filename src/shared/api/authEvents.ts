/**
 * Lets the HTTP client tell the auth layer "the session is gone" without importing React.
 * Only 401 responses trigger this. 403 (forbidden) never does: the user is still signed in.
 */
type Handler = () => void;
let handler: Handler | null = null;

export function setUnauthenticatedHandler(next: Handler | null): void {
  handler = next;
}

export function notifyUnauthenticated(): void {
  handler?.();
}
