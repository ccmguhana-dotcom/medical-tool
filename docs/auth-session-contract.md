# Proposed session contract (not implemented; needs the backend)

Phase 1 only simulates this with MSW. Nothing here is real security yet.

## Session
- `POST /auth/login` `{email, password}` → `200 {user}` + `Set-Cookie: SESSION=…; HttpOnly; Secure; SameSite=Lax; Path=/` (opaque server-side session id). Invalid → `401 {code:"INVALID_CREDENTIALS"}`. Never reveal which field was wrong.
- `GET /auth/session` → `200 {user}` or `401`. Called on every app load/refresh and on window focus.
- `POST /auth/logout` → `204`, server invalidates the session and clears the cookie.
- Idle and absolute timeouts are server-side. Any protected call after expiry returns `401 {code:"UNAUTHENTICATED"}`; `403` means signed in but not allowed (the app does **not** sign the user out).
- Tokens are never readable by JavaScript and never stored in `localStorage`/`sessionStorage`.
- Rotate the session id on login; apply login rate limiting / lockout server-side.

## CSRF (state-changing requests)
- Server sets a readable cookie `XSRF-TOKEN=<random>` (not HttpOnly, `Secure`, `SameSite=Lax`).
- The client (`src/shared/api/http.ts`) copies it into header `X-XSRF-TOKEN` on every POST/PUT/PATCH/DELETE; the server rejects mismatches with `403 {code:"CSRF"}`.
- Never use GET for state-changing operations. Validate `Origin`/`Host` as a second layer.

## Deployment
Serve the console and API from the same site (reverse proxy `/api`) so cookies stay first-party and CORS is unnecessary. If cross-origin, configure CORS with explicit origin + credentials and `SameSite` accordingly.
