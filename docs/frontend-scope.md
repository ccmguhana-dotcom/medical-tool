# Frontend scope

Only the **Platform Console** is built. Doctor, nurse, patient and clinic-app workflows are out of scope. Clinic-admin invite acceptance / password setup is a separate app, not part of this one.

## Done in Phase 1
- Project foundation: Vite, strict TypeScript, Router, TanStack Query, Mantine theme + reference CSS tokens, error boundary, not-found page, env validation, shared loading/empty/error states.
- Console layout: brand, Clinics / Plans / Audit log tabs, admin identity, sign out, responsive like the prototype, skip link.
- **Email + password login only** (no OTP/2FA/recovery codes/registration): validation, show/hide password, loading + duplicate-submit guard, invalid-credential and API-error messages, protected routes, session restore via `GET /auth/session`, logout, session-expiry handling (cache cleared, message shown), redirect back to the requested internal route. No console data is requested until the session check succeeds.
- **Clinics list**: reference columns, status badges, expiry + relative days, users, WhatsApp usage meter, search (name/city), quick filters, plan filter, clear filters, soonest-expiry order, result count, loading/error/empty/no-match states, filters kept in URL, table-to-card responsive layout.
- Routes: `/login`, `/clinics`, and protected placeholders `/clinics/new`, `/clinics/:id` (wide modal over the list; works on direct URL/refresh; closing returns to `/clinics` keeping filters), `/plans`, `/plans/new`, `/plans/:id/edit`, `/audit`.
- Dev mock API (MSW) with the same typed client and hooks as real mode.

## Not done (later phases)
Onboard-clinic wizard · clinic action dialogs (renew/extend, change plan, suspend/reactivate, grace settings, WhatsApp top-ups, plan overrides, resend invite, reset admin access) · activity log per clinic · Plans list and editor · Audit log · real backend integration.

## Needs the real Spring Boot backend
Real authentication (HttpOnly cookie, CSRF, lockout/rate limiting), authoritative status and expiry calculation, persistence, server-side audit records, invite delivery, and the final API contract.
