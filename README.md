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

### Mock helpers and reset (dev console)
`window.__mockConsole` offers: `expireSession()`, `resetData()`, `setToday('YYYY-MM-DD')`, `failNext(status, route?)` (route: clinics, clinic, plans, plan, audit, action), `scenario('empty'|'default')`.

**Mock data persists across refreshes.** Clinics, plans and audit entries (all fictional, no passwords/tokens/invite links) are saved as a versioned snapshot in `localStorage` key `clinic-console.mock-db`. Missing, corrupted or other-version data is discarded and the sample data is re-created. To reset: run `__mockConsole.resetData()` then reload, or delete that key in DevTools. This is a development convenience, **not a database**, and it is not part of production builds. Sample expiry dates are offsets from the mock clock at the moment the data is first created, so every status is present; set `VITE_MOCK_TODAY=2026-12-05` for reproducible dates.

A dark "Development mock" bar is always shown in mock mode. **Nothing is ever really sent**: invites, resends, access resets and WhatsApp top-ups are simulated records; no email, WhatsApp message or payment happens.

## Clinic ID
Each clinic has an internal UUID (`id`, used in URLs and as `clinic_id`) and a permanent Clinic ID (`clinicCode`, `CLN-000001`) allocated on successful onboarding and shown read-only. **Here it is simulated** by the mock; production allocation, transactions and tenant isolation are backend work described in [docs/multi-tenant-architecture.md](docs/multi-tenant-architecture.md). Mock data saved before Clinic IDs existed is discarded and re-seeded.

## Onboarding: duplicate checks and pharmacy
Step 1 searches existing clinics by name, warns on a shared phone number, blocks a confirmed duplicate (name + phone + address) and asks whether the clinic has an in-house pharmacy. Inventory starts enabled only when it does and the plan includes it. Step 3 warns when the admin email or mobile already has an account. **All of this is simulated** by `src/mocks`; the backend must enforce it. Hiding inventory screens belongs to the Clinic App, which is not in this repo. Mock data saved before this change is discarded and re-seeded.

## What works where
| | Mock mode (dev server) | Real API mode |
|---|---|---|
| Screens | Login, Clinics, Onboard clinic, Clinic details + all actions, Plans (list/new/edit), Audit log | Same screens, same hooks |
| Data | MSW + localStorage snapshot | Spring Boot (not built yet) |
| Status/expiry/search/sort/audit | Computed in `src/mocks/service.ts` | Must be computed by the backend |
| Login | Fictional credentials above | Real HttpOnly-cookie session (see auth contract) |

## API modes
| `VITE_API_MODE` | Meaning |
|---|---|
| `mock` | MSW intercepts `/api/*` in the browser. Dev server only; a production build refuses to start in this mode. |
| `real` | Calls `VITE_API_BASE_URL` (default `/api`). No fallback to mock data if it fails. |

No backend is configured in this repo, so `.env.development` uses `mock`.

## Proposed API (not final; see docs/open-decisions.md D12)
All responses are JSON validated with Zod. Clinic responses carry `id` (UUID) and server-allocated `clinicCode`. Errors: `{ code, message, fieldErrors? }` (400/409 carry `fieldErrors`). 401 = not signed in, 403 = not allowed. State-changing calls send `X-XSRF-TOKEN`.
`POST /auth/login` · `GET /auth/session` · `POST /auth/logout`
`POST /clinics/duplicate-check` · `POST /clinics/admin-identity-check`
`GET /clinics?show=&plan=` · `POST /clinics/search` `{q, show, plan}` (`q` matches name, city, phone or Clinic ID and is only ever sent in the body; server filters/sorts by expiry) · `POST /clinics` · `GET /clinics/{id}`
`POST /clinics/{id}/renewal` · `PUT /clinics/{id}/plan` · `PUT /clinics/{id}/suspension` · `PUT /clinics/{id}/grace` · `POST /clinics/{id}/top-ups` · `PUT /clinics/{id}/overrides` · `POST /clinics/{id}/admin/resend-invite` · `POST /clinics/{id}/admin/reset-access`
`GET /plans` · `GET /plans/{id}` · `POST /plans` · `PUT /plans/{id}` (no delete: plans are retired)
`GET /audit?clinicId=&platformOnly=&page=&pageSize=` (the server writes every audit entry; money is integer paise; subscription dates are `YYYY-MM-DD`)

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
