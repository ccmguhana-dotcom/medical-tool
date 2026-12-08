/**
 * DEVELOPMENT MOCK of the server's business logic: validation, status, expiry, audit.
 * In production the Spring Boot backend owns all of this; the browser only displays it.
 * Audit entries are created here, inside each mutation, exactly like a real server would.
 */
import type { z } from 'zod';
import { allowancesInputSchema, changePlanInputSchema, graceInputSchema, onboardInputSchema, renewInputSchema, suspensionInputSchema, topUpInputSchema, adminCheckInputSchema, duplicateCheckInputSchema } from '@/features/clinics/actionSchemas';
import { needsReview, type ClinicDetail, type ClinicSummary } from '@/features/clinics/schemas';
import { FEATURE_KEYS, planInputSchema, offeredMonths, type FeatureFlags, type Plan, type PlanInput } from '@/features/plans/schemas';
import { addMonths, daysBetween, formatDate, parseDateOnly } from '@/shared/lib/date';
import { formatRupees } from '@/shared/lib/money';
import { getMockToday } from './clock';
import { addAudit, allocateClinicCode, commit, getDb, getMockScenario, mockNow, nextId, type StoredClinic } from './db';
import { findAdminConflicts, findDuplicates } from './duplicates';
import { conflict, invalid, MockHttpError, notFound } from './errors';
import { snapshotTerms } from './planTerms';
import { computeStatus, daysToExpiry } from './status';

/* ------------------------------ helpers ------------------------------ */

export function parseWith<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (result.success) return result.data;
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.') || '_';
    fieldErrors[key] ??= issue.message;
  }
  throw invalid(fieldErrors);
}

const findClinic = (id: string): StoredClinic => {
  const c = getDb().clinics.find((x) => x.id === id);
  if (!c) throw notFound('Clinic');
  return c;
};
const findPlan = (id: string): Plan | undefined => getDb().plans.find((p) => p.id === id);
const planOrThrow = (id: string): Plan => {
  const p = findPlan(id);
  if (!p) throw invalid({ planId: 'This plan does not exist.' });
  return p;
};

const clinicStatus = (c: StoredClinic, today: string) =>
  computeStatus({ expiry: c.expiry, suspended: c.suspended, trial: c.trial, graceDays: c.graceDays, readOnlyAfterGrace: c.readOnlyAfterGrace }, today);

function record(c: StoredClinic | null, action: string) {
  if (c) c.updatedAt = mockNow();
  addAudit({ clinicId: c?.id ?? null, clinicName: c?.name ?? null, action });
  commit();
}

/* ------------------------------ read models ------------------------------ */

export function toSummary(c: StoredClinic, today = getMockToday()): ClinicSummary {
  const plan = findPlan(c.planId);
  return {
    id: c.id, clinicCode: c.clinicCode, name: c.name, city: c.city, phone: c.phone, planId: c.planId, planName: plan?.name ?? 'Unknown plan', durationMonths: c.durationMonths,
    expiry: c.expiry, daysToExpiry: daysToExpiry(c.expiry, today), status: clinicStatus(c, today),
    users: c.users, messagesUsed: c.messagesUsed, messagesIncluded: c.terms.messages,
  };
}

export function toDetail(c: StoredClinic, today = getMockToday()): ClinicDetail {
  const plan = findPlan(c.planId);
  const effective = Object.fromEntries(FEATURE_KEYS.map((k) => [k, c.overrides[k] ?? c.terms.features[k]])) as FeatureFlags;
  return {
    ...toSummary(c, today),
    address: c.address, hasPharmacy: c.hasPharmacy, inventoryEnabled: c.inventoryOn && effective.inventory, createdAt: c.createdAt, updatedAt: c.updatedAt, plan: { id: c.planId, name: plan?.name ?? 'Unknown plan', active: plan?.active ?? false },
    startDate: c.startDate, suspended: c.suspended, trial: c.trial, graceDays: c.graceDays, readOnlyAfterGrace: c.readOnlyAfterGrace,
    storageGb: c.terms.storageGb, maxDoctors: c.terms.maxDoctors, maxOtherUsers: c.terms.maxOtherUsers,
    extraDoctors: c.extraDoctors, extraOtherUsers: c.extraOtherUsers, overrides: c.overrides,
    planFeatures: c.terms.features, effectiveFeatures: effective,
    topUps: [...c.topUps].sort((a, b) => b.date.localeCompare(a.date)), topUpTotal: c.topUps.reduce((n, t) => n + t.size, 0),
    admin: { ...c.admin, inviteSimulated: true },
  };
}

export function allClinicSummaries(): ClinicSummary[] {
  if (getMockScenario() === 'empty') return [];
  const today = getMockToday();
  return getDb().clinics.map((c) => toSummary(c, today));
}

export const getClinicDetail = (id: string) => toDetail(findClinic(id));
export const listPlans = (): Plan[] => getDb().plans;
export const getPlan = (id: string): Plan => {
  const p = findPlan(id);
  if (!p) throw notFound('Plan');
  return p;
};

/* ------------------------------ clinic mutations ------------------------------ */

export function onboardClinic(body: unknown): ClinicDetail {
  const input = parseWith(onboardInputSchema, body);
  const db = getDb();
  const plan = planOrThrow(input.planId);
  if (!plan.active) throw invalid({ planId: 'This plan is retired and cannot be chosen for a new clinic.' });
  if (!offeredMonths(plan).includes(input.durationMonths)) throw invalid({ durationMonths: `${plan.name} does not offer ${input.durationMonths} months.` });
  if (!parseDateOnly(input.startDate)) throw invalid({ startDate: 'Choose a valid start date.' });
  // Checked again at creation time, whatever the browser showed while typing.
  const matches = findDuplicates(input);
  const existing = matches.find((m) => m.confirmed);
  if (existing) throw new MockHttpError(409, 'DUPLICATE_CLINIC', `Clinic Already Registered: ${existing.name} (${existing.clinicCode}).`);
  const toReview = matches.filter(needsReview);
  if (toReview.some((m) => !input.reviewedDuplicateIds.includes(m.id))) {
    throw new MockHttpError(409, 'DUPLICATE_REVIEW_REQUIRED', 'Review the possible duplicate clinics before creating this one.');
  }
  const accounts = findAdminConflicts(input.admin);
  if (accounts.length) {
    throw conflict(
      {
        ...(accounts.some((a) => a.field === 'email') && { 'admin.email': 'This email is already used by another clinic admin.' }),
        ...(accounts.some((a) => a.field === 'mobile') && { 'admin.mobile': 'This mobile number is already used by another clinic admin.' }),
      },
      'These admin details already belong to an account. Review them before continuing.',
    );
  }
  const withoutInventory = input.hasPharmacy && !plan.features.inventory;
  if (withoutInventory && !input.inventoryAcknowledged) {
    throw invalid({ inventoryAcknowledged: `Confirm that you want to continue without inventory management, or choose another plan.` });
  }
  const now = mockNow();
  const clinic: StoredClinic = {
    id: crypto.randomUUID(), clinicCode: allocateClinicCode(), name: input.name, city: input.city, address: input.address, phone: input.phone,
    hasPharmacy: input.hasPharmacy, inventoryOn: input.hasPharmacy && plan.features.inventory, createdAt: now, updatedAt: now,
    planId: plan.id, terms: snapshotTerms(plan), durationMonths: input.durationMonths,
    startDate: input.startDate, expiry: addMonths(input.startDate, input.durationMonths),
    users: 1, messagesUsed: 0, trial: false, suspended: false,
    graceDays: plan.defaultGraceDays, readOnlyAfterGrace: plan.defaultReadOnlyAfterGrace,
    extraDoctors: 0, extraOtherUsers: 0, overrides: {}, topUps: [],
    admin: { name: input.admin.name, phone: input.admin.mobile, email: input.admin.email, role: input.admin.role, inviteState: 'pending' },
  };
  db.clinics.push(clinic);
  for (const m of toReview) {
    const why = m.samePhone ? 'same phone number' : 'same name';
    record(clinic, `Duplicate review: registered as a different clinic from ${m.name} (${m.clinicCode}), ${why}`);
  }
  if (withoutInventory) record(clinic, 'Accepted: clinic has a pharmacy but the plan has no Inventory & Medicine Billing');
  record(clinic, 'Clinic onboarded and admin invite created (simulated, nothing was sent)');
  return toDetail(clinic);
}

export function renewClinic(id: string, body: unknown): ClinicDetail {
  const input = parseWith(renewInputSchema, body);
  const c = findClinic(id);
  const plan = findPlan(c.planId);
  if (!plan || !offeredMonths(plan).includes(input.durationMonths)) throw invalid({ durationMonths: `${plan?.name ?? 'This plan'} does not offer ${input.durationMonths} months.` });
  if (!parseDateOnly(input.newExpiry)) throw invalid({ newExpiry: 'Choose a valid date.' });
  const today = getMockToday();
  if (daysBetween(today, input.newExpiry) <= 0 || daysBetween(c.expiry, input.newExpiry) <= 0) {
    throw invalid({ newExpiry: 'Choose a date later than today and the current expiry.' });
  }
  c.durationMonths = input.durationMonths;
  c.expiry = input.newExpiry;
  // Trial handling on renewal is an open decision: the flag is deliberately left untouched.
  record(c, `Renewed for ${input.durationMonths} months until ${formatDate(input.newExpiry)}`);
  return toDetail(c);
}

export function changePlan(id: string, body: unknown): ClinicDetail {
  const input = parseWith(changePlanInputSchema, body);
  const c = findClinic(id);
  const plan = planOrThrow(input.planId);
  if (!plan.active) throw invalid({ planId: 'This plan is retired and cannot be chosen.' });
  if (!offeredMonths(plan).includes(input.durationMonths)) throw invalid({ durationMonths: `${plan.name} does not offer ${input.durationMonths} months.` });
  if (c.planId === plan.id && c.durationMonths === input.durationMonths) throw conflict({ planId: 'The clinic is already on this plan and duration.' }, 'Nothing to change.');
  c.planId = plan.id;
  c.durationMonths = input.durationMonths;
  c.terms = snapshotTerms(plan); // new assignment takes the plan's CURRENT terms
  // Expiry is deliberately unchanged: no proration, no payment (open decision).
  record(c, `Plan changed to ${plan.name}, ${input.durationMonths} months (expiry unchanged)`);
  return toDetail(c);
}

export function setSuspension(id: string, body: unknown): ClinicDetail {
  const { suspended } = parseWith(suspensionInputSchema, body);
  const c = findClinic(id);
  if (c.suspended === suspended) throw conflict({}, suspended ? 'This clinic is already suspended.' : 'This clinic is not suspended.');
  c.suspended = suspended;
  record(c, suspended ? 'Clinic suspended' : 'Clinic reactivated');
  return toDetail(c);
}

export function saveGrace(id: string, body: unknown): ClinicDetail {
  const input = parseWith(graceInputSchema, body);
  const c = findClinic(id);
  c.graceDays = input.graceDays;
  c.readOnlyAfterGrace = input.readOnlyAfterGrace;
  record(c, `Grace set to ${input.graceDays} days, read-only after grace ${input.readOnlyAfterGrace ? 'on' : 'off'}`);
  return toDetail(c);
}

export function addTopUp(id: string, body: unknown): ClinicDetail {
  const input = parseWith(topUpInputSchema, body);
  const c = findClinic(id);
  if (!parseDateOnly(input.date)) throw invalid({ date: 'Choose a valid date.' });
  c.topUps.push({ id: nextId('t'), size: input.size, amountPaise: input.amountPaise, date: input.date });
  record(c, `Top-up recorded manually: ${input.size.toLocaleString('en-IN')} messages, ${formatRupees(input.amountPaise)} (no payment taken)`);
  return toDetail(c);
}

export function saveAllowances(id: string, body: unknown): ClinicDetail {
  const input = parseWith(allowancesInputSchema, body);
  const c = findClinic(id);
  c.extraDoctors = input.extraDoctors;
  c.extraOtherUsers = input.extraOtherUsers;
  c.overrides = Object.fromEntries(FEATURE_KEYS.flatMap((k) => (input.overrides[k] === null ? [] : [[k, input.overrides[k]]])));
  record(c, 'Plan overrides updated');
  return toDetail(c);
}

export function resendInvite(id: string): ClinicDetail {
  const c = findClinic(id);
  c.admin.inviteState = 'pending';
  record(c, 'Admin invite resent (simulated, nothing was sent)');
  return toDetail(c);
}

export function resetAdminAccess(id: string): ClinicDetail {
  const c = findClinic(id);
  c.admin.inviteState = 'reset_pending';
  record(c, 'Admin access reset, new invite pending (simulated, nothing was sent)');
  return toDetail(c);
}

/* ------------------------------ identity checks (read-only) ------------------------------ */

export const checkDuplicates = (body: unknown) => ({ matches: findDuplicates(parseWith(duplicateCheckInputSchema, body)) });
export const checkAdminIdentity = (body: unknown) => ({ conflicts: findAdminConflicts(parseWith(adminCheckInputSchema, body)) });

/* ------------------------------ plan mutations ------------------------------ */

function checkPlanName(name: string, exceptId?: string) {
  if (getDb().plans.some((p) => p.id !== exceptId && p.name.toLowerCase() === name.toLowerCase())) throw conflict({ name: 'A plan with this name already exists.' }, 'Plan name already in use.');
}

export function createPlan(body: unknown): Plan {
  const input: PlanInput = parseWith(planInputSchema, body);
  checkPlanName(input.name);
  const plan: Plan = { ...input, id: nextId('p') };
  getDb().plans.push(plan);
  record(null, `Plan created: ${plan.name}`);
  return plan;
}

export function updatePlan(id: string, body: unknown): Plan {
  const input = parseWith(planInputSchema, body);
  const db = getDb();
  const index = db.plans.findIndex((p) => p.id === id);
  if (index < 0) throw notFound('Plan');
  checkPlanName(input.name, id);
  const before = db.plans[index]!;
  const after: Plan = { ...input, id };
  // Clinics keep their own terms snapshot (see planTerms.ts): nothing to propagate here.
  db.plans[index] = after;
  const notes = [`Plan updated: ${after.name}`];
  if (before.active && !after.active) notes.push('retired');
  if (!before.active && after.active) notes.push('reactivated');
  record(null, notes.join(', '));
  return after;
}

/* ------------------------------ audit ------------------------------ */

export function queryAudit(params: { clinicId: string | null; platformOnly: boolean; page: number; pageSize: number }) {
  const all = getDb().audit.filter((e) => (params.platformOnly ? e.clinicId === null : params.clinicId ? e.clinicId === params.clinicId : true));
  const start = (params.page - 1) * params.pageSize;
  return { items: all.slice(start, start + params.pageSize), total: all.length, page: params.page, pageSize: params.pageSize };
}
