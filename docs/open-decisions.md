# Open decisions

Do not guess these; Phase 1 does not depend on them.

| # | Question | Current behaviour / note |
|---|---|---|
| D1 | **Read-only OFF**: when "read-only after grace" is OFF, should an expired clinic stay in *Grace* forever? | **Provisional.** Mirrors the prototype (stays Grace). Confirm before production. Tested in `src/mocks/status.test.ts`. |
| D2 | **GST billing** (prototype OP-1) | Not built. Plan editor will show it disabled. |
| D3 | **WhatsApp quota period** (OP-5): per month or per subscription term? What happens at zero? | Not defined. List shows used vs plan-included only. |
| D4 | **Top-up policy** (OP-7) | Phase 2 records packs manually, no payment. Rules (expiry, price, limits) undecided. |
| D5 | **Effect of plan edits on existing subscriptions** | Undecided. See D13 for the provisional mock policy. |
| D6 | **Renewal start date**: manual new-expiry entry is kept; no auto-calculation. | Prototype validation preserved for Phase 2. |
| D7 | **Plan change**: expiry preserved, no proration. | Prototype behaviour. |
| D8 | **Trial**: only the Trial status exists. No duration or conversion rules. | Renewal deliberately leaves the Trial flag unchanged (the prototype cleared it). Server decides. |
| D9 | Invite expiry window (prototype: 24 h) and delivery channel | Console only triggers/resends via API; acceptance is another app. |
| D10 | Login hardening: lockout, rate limiting, network restriction (office IP/VPN) | Backend/infrastructure; no 2FA in this app. |
| D11 | Pagination and sort options for Clinics | Phase 1 returns the full list; add paging when real data volume is known. |
| D12 | Final endpoint names and error format | Proposed only. |
| D13 | **PROVISIONAL mock policy for plan edits** | Editing a plan keeps the terms existing clinics hold (messages, storage, user limits, features) and applies the edited terms to future assignments (onboarding, change plan). Name/retired status are live. Isolated in `src/mocks/planTerms.ts`; backend must confirm. |
| D14 | Audit actor, timestamps and retention | Mock writes "Platform Admin" and the mock date + current UTC time. Real backend must record the authenticated user id and server time. |
| D15 | Duplicate clinic rules (**proposed**, from the product revision) | Blocked: same normalised name + phone + address + city. Same phone or same name: allowed after "This is a Different Clinic" (recorded in the audit log). Similar name: shown only. |
| D16 | Playwright end-to-end tests | Not installed (no dependency added without approval); component/integration tests cover the flows. |
| D17 | **ID format clash**: the requirements document (3.2) gives `CLN-000123` as an example **Patient** ID; the agreed Clinic ID format is also `CLN-000001`. | Clinic ID built as agreed. Choose a different Patient ID prefix before the Clinic App is built. |
| D18 | One person managing several clinics; console access to user accounts | Not supported: an admin email or mobile already in use is rejected for review. Accounts are clinical data the console database user cannot read, so the backend needs a narrow lookup. |
| D19 | Turning inventory on later (plan upgrade) or changing pharmacy availability | Not automatic. The Clinic Admin switches inventory on in the Clinic App (A-6). The console cannot edit `has_pharmacy` after onboarding. |
| D20 | Console 2FA | The requirements document (4.13, 7.1) says 2FA is mandatory for console users; the console was built without it on your instruction. Confirm before production. |
| D21 | Phone search and URLs | **Decided:** search text is kept in page memory (cleared on refresh) and sent as `POST /clinics/search`; it is never in a URL. The backend must also keep request bodies out of its logs. |
