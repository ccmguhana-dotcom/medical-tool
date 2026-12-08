# Clinic Platform Console (frontend)

Internal console for the Platform Admin team to manage clinic subscriptions. **Scope: Platform Console only.**
Never build the Clinic App, doctor, nurse, patient or clinical workflows here.

## Stack
React 19 · TypeScript (strict) · Vite · React Router 7 · TanStack Query 5 · React Hook Form + Zod 4 · Mantine 9 (restyled with CSS) · MSW 3 (dev mock API) · Vitest + React Testing Library.
Future backend: Spring Boot + PostgreSQL (not in this repo).

## Commands
- `npm run dev` start (mock API, http://localhost:5173)
- `npm run check` typecheck + lint + tests + production build (run before finishing any change)
- `npm run typecheck` · `npm run lint` · `npm test` · `npm run build`

## Design rules (do not break)
- Source of truth for look and labels: `reference/platform-console-prototype.html` (read-only, never edit; never reuse its minified bundle).
- Times New Roman, tokens in `src/styles/tokens.css`, class names in `src/styles/console.css` mirror the prototype.
- Top navigation (Clinics · Plans · Audit log). No sidebar, no generic dashboard look.
- Mantine is themed to match; Mantine CSS is imported as a CSS layer so our unlayered CSS wins.
- Table becomes cards under 760px, exactly like the prototype.

## Architecture rules
- Feature folders: `src/features/{auth,clinics,plans,audit}`, shared code in `src/shared`, app wiring in `src/app`, dev-only mocks in `src/mocks`.
- One typed fetch client (`src/shared/api/http.ts`) for mock and real mode; responses validated with Zod. Same TanStack Query hooks in both modes.
- `VITE_API_MODE` must be explicit. Mock mode works only on the dev server; no silent fallback from real to mock.
- Status, days-to-expiry, search, filter and sort are **server** logic (mocked in `src/mocks`); the browser only displays them.
- Subscription dates are date-only strings (`YYYY-MM-DD`); never `new Date("YYYY-MM-DD")` for display or arithmetic. Use `src/shared/lib/date.ts`.
- Never put passwords/tokens/personal data in URLs, `localStorage` or `VITE_*` variables. No 2FA/OTP in this app.
- Every in-scope screen is implemented. Success toasts appear only after a successful response; never fake success. Mutations go through `useClinicAction`/plan hooks and invalidate clinics + audit.
- Forms: React Hook Form + Zod, string inputs (so `0` differs from empty), server field errors via `applyServerError`, duplicate-submit guard via `useSubmitLock`, unsaved-change guard via `useUnsavedChangesGuard`. Money is integer paise (`src/shared/lib/money.ts`).
- Mock backend: `src/mocks/service.ts` (logic + audit), `db.ts` (versioned localStorage snapshot, dev only), `planTerms.ts` (provisional plan-edit policy). Reset with `__mockConsole.resetData()`.
- Clinics have an internal UUID `id` and a server-allocated, read-only `clinicCode` (`CLN-000001`). Never send, edit or derive it in the browser; never treat it as authorisation. See `docs/multi-tenant-architecture.md`.
- Duplicate detection and pharmacy/inventory rules are server logic (`src/mocks/duplicates.ts`, `service.ts`); normalisation is `src/shared/lib/identity.ts`. Product requirements: `Clinic_App_Requirements_and_UX_Flow` (PDF, kept outside this repo).
- Do not invent business rules; unresolved ones live in `docs/open-decisions.md`.

## Docs
`docs/frontend-scope.md` · `docs/implementation-plan.md` · `docs/open-decisions.md` · `docs/auth-session-contract.md` · `docs/multi-tenant-architecture.md`
