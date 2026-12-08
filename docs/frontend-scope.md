# Frontend scope

Only the **Platform Console** is built. Doctor, nurse, patient and clinic-app workflows are out of scope. Clinic-admin invite acceptance / password setup, 2FA/OTP and public registration are not part of this app.

## Done (all in-scope screens work end to end against the dev mock)
- Foundation: Vite, strict TypeScript, Router, TanStack Query, Mantine theme + reference CSS, error boundary, env validation, shared loading/empty/error states, mock-mode banner.
- **Login** (email + password): validation, show/hide password, duplicate-submit guard, protected routes, session restore, logout, expiry handling, safe redirect, 401 vs 403.
- **Clinics list**: reference columns ("Plan and duration", "Expiry and days left", "Total users"), "Status & expiry" grouped filter, "Subscription plan" filter, search, clear filters, count, expiry sort, status/plan filters in the URL (search text is kept out of it), states.
- **Onboard clinic** (`/clinics/new`): 3 steps with RHF + Zod, per-step validation, values kept, full revalidation on submit, price and calendar-month expiry preview, active plans only, no-plan state with link to create one, duplicate-submit guard, server field errors, unsaved-changes warning, "Clinic created" page with invite-pending and simulated-invite notice, then View clinic.
- **Clinic details** (`/clinics/:id`, modal over the list; direct URL, refresh, back/forward, close keeps filters): renew/extend, change plan, suspend/reactivate (confirm), grace days + read-only, WhatsApp top-up record, extra doctors/other users and feature overrides (inherit/On/Off), resend invite, reset admin access (confirm), per-clinic activity log. Every action: validation, pending state, cancel, API errors, success toast only after success, query invalidation, server-side audit entry.
- **Plans**: list, `/plans/new`, `/plans/:id/edit` with all fields; zero vs empty distinguished; retire (never delete); GST unavailable; data export always on; unsaved-changes warning.
- **Audit log**: When / Who / Clinic / Action, filter by stable clinic id or platform-wide, pagination (10 per page), states.
- Dev mock API (MSW) with a localStorage-persisted, versioned, fictional dataset and the same typed client and hooks as real mode.

- **Clinic ID**: permanent `CLN-000001`-style ID (simulated allocation) on the list, search, details (copy) and onboarding confirmation (copy). See multi-tenant-architecture.md.

- **Duplicate prevention and pharmacy** (simulated server rules): existing-clinic suggestions, shared-phone and same-name review, confirmed-duplicate block, admin account conflicts, in-house pharmacy answer, plan compatibility acknowledgement.

## Provisional rules (see open-decisions.md)
Read-only OFF keeps an expired clinic in Grace (D1) · editing a plan does not change existing clinics' terms (D5/D13) · renewal does not touch the Trial flag (D8) · plan changes keep expiry, no proration, no payment (D7) · top-ups are manual records (D4).

## Needs the real Spring Boot backend
Real authentication (HttpOnly cookie, CSRF, lockout/rate limiting), authoritative status/expiry/search/sort, persistence, authoritative audit records (actor from the session), invite/reset delivery, the final API contract, and confirmation of the open decisions.
