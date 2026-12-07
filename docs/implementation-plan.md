# Implementation plan

| Phase | Content | State |
|---|---|---|
| 1 | Foundation, theme, layout, login, protected routes, Clinics list, placeholders, mock API, tests | **Done** |
| 2 | Clinic detail modal content + actions: renew/extend (manual new expiry, existing validation), change plan (expiry unchanged, no proration), suspend/reactivate, grace settings, top-up record, overrides, resend invite / reset admin access (confirm dialogs), per-clinic activity log | Planned |
| 3 | Onboard-clinic 3-step wizard (React Hook Form + per-step Zod) | Planned |
| 4 | Plans list + editor (durations, prices, features, limits, lifecycle defaults) | Planned |
| 5 | Audit log (needs server audit record keyed by clinic id and actor id) | Planned |
| 6 | Integrate real Spring Boot API: confirm contract, switch `VITE_API_MODE=real`, cookie/CSRF, pagination, e2e smoke tests | Blocked on backend |

Rules for every phase: keep the prototype look; mutations use TanStack `useMutation` + invalidate; state-changing calls are POST/PUT/PATCH/DELETE only; no step is marked done without `npm run check`.
