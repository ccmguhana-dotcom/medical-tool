# Clinic ID and tenant isolation (backend requirements)

**Status:** nothing in this file is implemented in this repo except where marked *simulated*. There is no backend or database here.

## Two identifiers
| | `platform.clinics.id` | `platform.clinics.clinic_code` |
|---|---|---|
| Value | UUID primary key | `CLN-000001`, sequential, unique |
| Use | Foreign key (`clinic_id`) on every tenant record; API paths | Shown to people: list, details, onboarding confirmation, search |
| Changes | Never | Never; not accepted from any client; never reissued |

A Clinic ID is **not** a secret and **not** an authorisation check. Anyone can guess `CLN-000002`.

## Allocation (production)
Use a one-row counter table updated inside the onboarding transaction. The row lock serialises concurrent onboarding, and a rolled-back creation also rolls back the number. (A plain sequence is also unique but leaves gaps after failures. Never use `MAX(id) + 1` or a list length.)

```sql
CREATE TABLE platform.clinic_code_counter (only_row boolean PRIMARY KEY DEFAULT true CHECK (only_row), last_number bigint NOT NULL);
INSERT INTO platform.clinic_code_counter (last_number) VALUES (0);

CREATE TABLE platform.clinics (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_code text NOT NULL UNIQUE CHECK (clinic_code ~ '^CLN-[0-9]{6,}$')
  -- ... clinic details
);

-- inside the onboarding transaction:
UPDATE platform.clinic_code_counter SET last_number = last_number + 1 RETURNING last_number;
```
Also block `UPDATE` of `clinic_code` (column privileges or a trigger), and do not hard-delete the counter or reseed it.

## Onboarding transaction (`POST /clinics`)
One transaction: allocate code → insert clinic → insert subscription → create/link initial admin → write the audit entry. All rows carry the same `clinic_id`. Any failure rolls back everything. Send the invite only after commit (for example through an outbox).

**Duplicate submission:** the server needs its own protection (an idempotency key stored with a unique constraint, plus whatever business uniqueness rules are agreed, D15). The console's button lock is a convenience only.

## Tenant isolation
Shared database, shared clinical schema. Following the same model, users, patients, families, visits, prescriptions, bills, test results, inventory, messages and audit logs each have `clinic_id uuid NOT NULL REFERENCES platform.clinics(id)`. (Audit entries for platform-wide actions such as plan edits have no clinic, so that column is nullable for the audit table only.)

- The clinic context comes from the **authenticated session** on the server, never from a typed Clinic ID, URL parameter, header chosen by the client, or frontend filtering.
- Enforce it twice: backend authorisation, and PostgreSQL Row-Level Security.

```sql
ALTER TABLE patient ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient FORCE ROW LEVEL SECURITY;
CREATE POLICY patient_tenant ON patient
  USING      (clinic_id = current_setting('app.clinic_id')::uuid)
  WITH CHECK (clinic_id = current_setting('app.clinic_id')::uuid);
-- per transaction, from the verified session:  SET LOCAL app.clinic_id = '<uuid>';
```
The application's database role must not be a superuser or have `BYPASSRLS`. With connection pooling use `SET LOCAL` only.

Following the requirements document (section 6): clinics, plans, subscriptions, quotas and console users live in a separate **platform schema** with its own database user, which has **no grants on clinical tables**. The console never sees patient data.

## Clinic identity (platform schema, existing `clinics` table)
Add to `platform.clinics` rather than creating another table: `id`, `clinic_code`, `name`, `name_normalized`, `phone`, `phone_normalized` (E.164), `city`, `address`, `address_normalized`, `has_pharmacy`, `created_at`, `created_by`, `updated_at`, `updated_by`.

```sql
CREATE INDEX clinics_name_trgm  ON platform.clinics USING gin (name_normalized gin_trgm_ops); -- partial name search (pg_trgm)
CREATE INDEX clinics_phone      ON platform.clinics (phone_normalized);
-- the confirmed-duplicate rule, safe under concurrent registration. NOT unique on name or phone alone.
CREATE UNIQUE INDEX clinics_identity ON platform.clinics (name_normalized, phone_normalized, address_normalized, lower(city));
```
The backend computes the normalised values (use libphonenumber for phones) with the same rules everywhere. `inventory_enabled` stays in the clinic's settings (`clinic_settings.features_on`, clinical data): it is initialised in the onboarding transaction as `has_pharmacy AND plan includes inventory`, and the server must additionally require the plan or override to permit it on every request. Duplicate-review decisions go to `console_audit_log`.

**Open (D18):** user accounts are clinical data, which the console database user cannot read, yet onboarding must detect an existing admin phone/email. The backend needs one narrow, audited lookup that returns only clinic and role.

## What the prototype simulates
`src/mocks` imitates allocation with a counter in the localStorage snapshot, uses random UUIDs for new clinics, and keeps subscription and admin details inside the clinic record. Duplicate detection runs over the same sample data, the admin account check knows only initial admins, and no invite is sent. It has no transactions, concurrency control, unique constraints, RLS or authorisation. `__mockConsole.resetData()` deletes all mock data, so numbering restarts; production must never do that.
