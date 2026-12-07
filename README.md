# Clinic Platform Console (frontend)

React + TypeScript frontend for the **Platform Console** (Platform Admin team only). The backend (Spring Boot + PostgreSQL) does not exist yet; during development a mock API (MSW) stands in for it.

> **Status: Phase 1.** Login, protected routes, console layout and a working Clinics list are done. Everything else is a clearly marked placeholder. See [docs/frontend-scope.md](docs/frontend-scope.md).

## Run it
Needs Node 22.13+ (tested on 22.16).

```bash
npm install
npm run dev        # http://localhost:5173
```

`.env.development` already sets `VITE_API_MODE=mock`. See `.env.example` for all variables.

## Fictional development login
Works **only** with the mock API (`VITE_API_MODE=mock`, dev server):

| Field | Value |
|---|---|
| Email | `platform.admin@example.com` |
| Password | `ConsoleDev#2026` |

Also: signing in as `server-error@example.com` (any password) simulates a 503 so you can see the server-error message.
These values exist only in `src/mocks/handlers.ts`. They are not shipped in production builds.

### The mock session is a simulation, not security
After a mock login a boolean flag is kept in `sessionStorage` so a page refresh stays signed in. It holds no password, token or credential, and anyone can set or clear it from the browser console. Real security is the HttpOnly-cookie session described in [docs/auth-session-contract.md](docs/auth-session-contract.md), which needs the real backend. **Real authentication is not implemented in this repo.**

### Mock helpers (dev console)
`window.__mockConsole` offers: `expireSession()`, `reset()`, `setToday('YYYY-MM-DD')`, `failNext(status, route?)`, `scenario('empty'|'default')`.

Mock data lives in memory; a page reload (or `__mockConsole.reset()`) restores it. Fixture expiry dates are offsets from the mock clock, so every status (Trial, Active, Expiring, Grace, Read-only, Suspended) is always present. Set `VITE_MOCK_TODAY=2026-12-05` for reproducible dates.

## API modes
| `VITE_API_MODE` | Meaning |
|---|---|
| `mock` | MSW intercepts `/api/*` in the browser. Dev server only; a production build refuses to start in this mode. |
| `real` | Calls `VITE_API_BASE_URL` (default `/api`). No fallback to mock data if it fails. |

Endpoints are **proposed** until a backend contract exists: `POST /auth/login`, `GET /auth/session`, `POST /auth/logout`, `GET /clinics?q=&show=&plan=`, `GET /clinics/{id}`, `GET /plans`.

## Scripts
`npm run dev` · `npm run build` · `npm test` · `npm run lint` · `npm run typecheck` · `npm run check` (all of them)

## Layout
```
src/app        router, providers, theme, layout, env
src/styles     tokens.css + console.css (from the prototype)
src/shared     api client, lib (dates), ui (buttons, states)
src/features   auth · clinics · plans · audit
src/mocks      dev-only MSW handlers, fixtures, mock clock/status logic
reference/     original prototype (read-only)
```
