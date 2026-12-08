/**
 * DEVELOPMENT MOCK DATABASE. Entirely fictional clinic-level records. No patient data, no passwords,
 * no tokens, no invite links.
 *
 * Persistence: a versioned snapshot in localStorage (key below) so clinics, plans and audit entries
 * survive a page refresh while you click through the console. THIS IS NOT A DATABASE: it is a
 * per-browser development convenience and is never part of a production build.
 * - Stored data that is missing, from another version or corrupted is discarded and re-seeded.
 * - Reset: `__mockConsole.resetData()` in the browser console, or clear this localStorage key.
 * - The mock LOGIN flag is separate (sessionStorage, see session.ts).
 */
import { z } from 'zod';
import { adminRoleSchema, clinicCodeSchema, dateOnlySchema, INVITE_STATES } from '@/features/clinics/schemas';
import { auditEntrySchema, type AuditEntry } from '@/features/audit/schemas';
import { featureFlagsSchema, planSchema, type Plan } from '@/features/plans/schemas';
import { addDays, addMonths } from '@/shared/lib/date';
import { getMockToday } from './clock';
import { snapshotTerms } from './planTerms';

export const STORAGE_KEY = 'clinic-console.mock-db';
export const STORAGE_VERSION = 3;

export const formatClinicCode = (n: number): string => `CLN-${String(n).padStart(6, '0')}`;
/** Fixed, fictional UUIDs for the sample clinics, so links and tests are stable. New clinics get random UUIDs. */
export const seedClinicId = (n: number): string => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const termsSchema = z.object({
  messages: z.number().int().nonnegative(),
  storageGb: z.number().int().nonnegative(),
  maxDoctors: z.number().int().nonnegative(),
  maxOtherUsers: z.number().int().nonnegative(),
  features: featureFlagsSchema,
});

export const storedClinicSchema = z.object({
  id: z.string(),
  clinicCode: clinicCodeSchema,
  name: z.string(),
  city: z.string(),
  address: z.string(),
  phone: z.string(),
  hasPharmacy: z.boolean(),
  /** The clinic's own on/off setting; the plan (or an override) must also permit the module. */
  inventoryOn: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
  planId: z.string(),
  terms: termsSchema,
  durationMonths: z.number().int().positive(),
  startDate: dateOnlySchema,
  expiry: dateOnlySchema,
  users: z.number().int().nonnegative(),
  messagesUsed: z.number().int().nonnegative(),
  trial: z.boolean(),
  suspended: z.boolean(),
  graceDays: z.number().int().nonnegative(),
  readOnlyAfterGrace: z.boolean(),
  extraDoctors: z.number().int().nonnegative(),
  extraOtherUsers: z.number().int().nonnegative(),
  overrides: featureFlagsSchema.partial(),
  topUps: z.array(z.object({ id: z.string(), size: z.number().int().positive(), amountPaise: z.number().int().nonnegative(), date: dateOnlySchema })),
  admin: z.object({ name: z.string(), phone: z.string(), email: z.string(), role: adminRoleSchema, inviteState: z.enum(INVITE_STATES) }),
});
export type StoredClinic = z.infer<typeof storedClinicSchema>;

const dbSchema = z.object({
  version: z.literal(STORAGE_VERSION),
  seq: z.number().int().nonnegative(),
  /** Highest Clinic ID number ever issued. Only goes up, so an ID is never issued twice. */
  lastClinicNumber: z.number().int().nonnegative(),
  plans: z.array(planSchema),
  clinics: z.array(storedClinicSchema),
  audit: z.array(auditEntrySchema),
});
export type MockDb = z.infer<typeof dbSchema>;

/* ------------------------------ seed ------------------------------ */

const SEED_PLANS: Plan[] = [
  {
    id: 'basic', name: 'Basic', description: 'Single-doctor clinics', active: true,
    durations: [{ months: 3, pricePaise: 450000 }, { months: 6, pricePaise: 800000 }, { months: 12, pricePaise: 1400000 }],
    features: { inventory: false, vitals: true, results: false, followup: false },
    maxDoctors: 1, maxOtherUsers: 2, includedMessages: 300, storageGb: 5, defaultGraceDays: 7, defaultReadOnlyAfterGrace: true,
  },
  {
    id: 'pro', name: 'Pro', description: 'Multi-doctor clinics with full features', active: true,
    durations: [{ months: 3, pricePaise: 900000 }, { months: 6, pricePaise: 1600000 }, { months: 12, pricePaise: 2800000 }],
    features: { inventory: true, vitals: true, results: true, followup: true },
    maxDoctors: 3, maxOtherUsers: 6, includedMessages: 1000, storageGb: 20, defaultGraceDays: 7, defaultReadOnlyAfterGrace: true,
  },
  {
    id: 'starter', name: 'Starter (2025)', description: 'Retired plan, kept for clinics that still use it', active: false,
    durations: [{ months: 12, pricePaise: 600000 }],
    features: { inventory: false, vitals: false, results: false, followup: false },
    maxDoctors: 1, maxOtherUsers: 1, includedMessages: 150, storageGb: 2, defaultGraceDays: 7, defaultReadOnlyAfterGrace: true,
  },
];

interface SeedClinic {
  name: string; city: string; planId: string; durationMonths: number; expiryOffset: number; users: number; messagesUsed: number;
  pharmacy?: boolean; trial?: boolean; suspended?: boolean; readOnlyAfterGrace?: boolean; extraDoctors?: number; extraOtherUsers?: number;
  overrides?: StoredClinic['overrides']; topUps?: StoredClinic['topUps'];
}

/** Expiry dates are offsets from the mock "today" so every status is represented on the day the data is seeded. */
const SEED_CLINICS: SeedClinic[] = [
  { name: 'Sri Clinic', city: 'Erode', planId: 'pro', durationMonths: 12, expiryOffset: 97, users: 4, messagesUsed: 820, extraDoctors: 1, overrides: { vitals: false }, topUps: [{ id: 't1', size: 500, amountPaise: 50000, date: '2026-11-20' }] },
  { name: 'Kumar Clinic', city: 'Salem', planId: 'basic', durationMonths: 3, expiryOffset: -7, users: 2, messagesUsed: 95 },
  { name: 'Sample Clinic A', city: 'Coimbatore', planId: 'basic', durationMonths: 3, expiryOffset: 77, users: 2, messagesUsed: 18, trial: true, pharmacy: true },
  { name: 'Sample Clinic B', city: 'Madurai', planId: 'pro', durationMonths: 6, expiryOffset: 10, users: 7, messagesUsed: 862 },
  { name: 'Sample Clinic C', city: 'Tiruppur', planId: 'basic', durationMonths: 12, expiryOffset: 25, users: 3, messagesUsed: 140 },
  { name: 'Sample Clinic D', city: 'Karur', planId: 'starter', durationMonths: 12, expiryOffset: -56, users: 2, messagesUsed: 111 },
  { name: 'Sample Clinic E', city: 'Namakkal', planId: 'pro', durationMonths: 12, expiryOffset: 197, users: 4, messagesUsed: 302, suspended: true },
  { name: 'Sample Clinic F', city: 'Trichy', planId: 'pro', durationMonths: 6, expiryOffset: 0, users: 3, messagesUsed: 410 }, // expires today
  { name: 'Sample Clinic G', city: 'Vellore', planId: 'basic', durationMonths: 3, expiryOffset: 15, users: 2, messagesUsed: 60 }, // exactly 15 days
  { name: 'Sample Clinic H', city: 'Salem', planId: 'pro', durationMonths: 12, expiryOffset: 30, users: 5, messagesUsed: 150 }, // exactly 30 days
  { name: 'Sample Clinic I', city: 'Thanjavur', planId: 'basic', durationMonths: 6, expiryOffset: 31, users: 2, messagesUsed: 300 }, // 31 days, quota fully used
  { name: 'Sample Clinic J', city: 'Erode', planId: 'basic', durationMonths: 3, expiryOffset: -8, users: 2, messagesUsed: 40 }, // one day past grace
  { name: 'Sample Clinic K', city: 'Dindigul', planId: 'pro', durationMonths: 6, expiryOffset: -20, users: 3, messagesUsed: 90, readOnlyAfterGrace: false, pharmacy: false }, // PROVISIONAL: stays Grace
];

function buildSeed(): MockDb {
  const today = getMockToday();
  const plans = structuredClone(SEED_PLANS);
  const clinics = SEED_CLINICS.map((s, i): StoredClinic => {
    const plan = plans.find((p) => p.id === s.planId)!;
    const expiry = addDays(today, s.expiryOffset);
    const startDate = addMonths(expiry, -s.durationMonths);
    const hasPharmacy = s.pharmacy ?? plan.features.inventory;
    return {
      id: seedClinicId(i + 1), clinicCode: formatClinicCode(i + 1), name: s.name, city: s.city, address: `Sample address, ${s.city}`, phone: `0424 20000${String(i).padStart(2, '0')}`,
      planId: plan.id, terms: snapshotTerms(plan), durationMonths: s.durationMonths, startDate, expiry,
      hasPharmacy, inventoryOn: hasPharmacy && plan.features.inventory, createdAt: `${startDate}T00:00:00Z`, updatedAt: `${startDate}T00:00:00Z`,
      users: s.users, messagesUsed: s.messagesUsed, trial: !!s.trial, suspended: !!s.suspended,
      graceDays: plan.defaultGraceDays, readOnlyAfterGrace: s.readOnlyAfterGrace ?? plan.defaultReadOnlyAfterGrace,
      extraDoctors: s.extraDoctors ?? 0, extraOtherUsers: s.extraOtherUsers ?? 0, overrides: s.overrides ?? {}, topUps: s.topUps ?? [],
      admin: { name: `Sample Admin ${i + 1}`, phone: `90000000${String(i + 1).padStart(2, '0')}`, email: `admin${i + 1}@example.com`, role: i % 3 === 0 ? 'Admin-only' : 'Doctor', inviteState: 'pending' },
    };
  });
  return { version: STORAGE_VERSION, seq: 100, lastClinicNumber: clinics.length, plans, clinics, audit: [] };
}

/* ------------------------------ storage ------------------------------ */

let db: MockDb | null = null;
let scenario: 'default' | 'empty' = 'default';

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // storage blocked by the browser
  }
}

function load(): MockDb {
  const store = storage();
  const raw = store?.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = dbSchema.safeParse(JSON.parse(raw));
      if (parsed.success) return parsed.data;
      console.warn('[mock] Stored development data is from another version or damaged. Starting from the sample data.');
    } catch {
      console.warn('[mock] Stored development data could not be read. Starting from the sample data.');
    }
    store?.removeItem(STORAGE_KEY);
  }
  return buildSeed();
}

export function getDb(): MockDb {
  db ??= load();
  return db;
}

// Another tab saved: drop this tab's copy so it cannot overwrite that data or issue the same Clinic ID again.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (event) => {
    if (event.key === STORAGE_KEY || event.key === null) db = null;
  });
}

/** Call after every mutation. Failure to persist (quota, blocked storage) never breaks the in-memory mock. */
export function commit(): void {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(getDb()));
  } catch {
    console.warn('[mock] Could not save development data to localStorage. Changes will be lost on refresh.');
  }
}

export function resetMockData(): void {
  scenario = 'default';
  db = null;
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Test/dev hook: forget the in-memory copy so the next request re-reads storage. */
export function forgetInMemoryDb(): void {
  db = null;
}

export function setMockScenario(next: 'default' | 'empty'): void {
  scenario = next;
}
export const getMockScenario = () => scenario;

export function nextId(prefix: string): string {
  const d = getDb();
  d.seq += 1;
  return `${prefix}${d.seq}`;
}

/**
 * Simulates the database allocating the next Clinic ID. Call only after every check has passed, in the same
 * step that stores the clinic, so a failed onboarding never uses up a number.
 */
export function allocateClinicCode(): string {
  const d = getDb();
  d.lastClinicNumber += 1;
  return formatClinicCode(d.lastClinicNumber);
}

/** Server time in the mock: the mock date with the real clock's UTC time. */
export const mockNow = (): string => `${getMockToday()}T${new Date().toISOString().slice(11, 19)}Z`;

export function addAudit(entry: { clinicId: string | null; clinicName: string | null; action: string }): AuditEntry {
  const record: AuditEntry = { id: nextId('a'), at: mockNow(), actor: 'Platform Admin', ...entry };
  getDb().audit.unshift(record);
  return record;
}
