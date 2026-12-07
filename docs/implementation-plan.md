# Implementation plan

| Phase | Content | State |
|---|---|---|
| 1 | Foundation, theme, layout, login, protected routes, Clinics list, mock API, tests | **Done** |
| 2 | Clinic detail + all actions + per-clinic activity log | **Done** (dev mock) |
| 3 | Onboard-clinic 3-step wizard | **Done** (dev mock) |
| 4 | Plans list + create/edit | **Done** (dev mock) |
| 5 | Audit log with filter and pagination | **Done** (dev mock) |
| 6 | Integrate the real Spring Boot API: confirm contract, switch `VITE_API_MODE=real`, cookie/CSRF, e2e smoke tests (Playwright is not installed in this repo yet) | Blocked on backend |

Rules for every change: keep the prototype look; mutations use TanStack `useMutation` + invalidate; state-changing calls are never GET; run `npm run check`.
