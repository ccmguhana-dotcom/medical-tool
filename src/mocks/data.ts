/**
 * DEVELOPMENT MOCK DATA. Entirely fictional clinic-level records. No patient data.
 * Expiry dates are offsets from the mock clock so every status is always represented,
 * whatever day you run the app. The data lives in memory: a page reload (or __mockConsole.reset())
 * restores it. Phase 1 has no write endpoints, so nothing here changes between resets.
 */
import { addDays } from '@/shared/lib/date';
import type { ClinicSummary } from '@/features/clinics/schemas';
import { getMockToday } from './clock';
import { computeStatus, daysToExpiry } from './status';

export interface MockPlan {
  id: string;
  name: string;
  active: boolean;
  messages: number;
  graceDays: number;
}

export interface MockClinic {
  id: string;
  name: string;
  city: string;
  planId: string;
  durationMonths: number;
  /** Days from the mock "today" to expiry (negative = already expired). */
  expiryOffset: number;
  users: number;
  messagesUsed: number;
  trial?: boolean;
  suspended?: boolean;
  graceDays?: number;
  readOnlyAfterGrace?: boolean;
}

export const MOCK_PLANS: MockPlan[] = [
  { id: 'basic', name: 'Basic', active: true, messages: 300, graceDays: 7 },
  { id: 'pro', name: 'Pro', active: true, messages: 1000, graceDays: 7 },
];

const SEED: MockClinic[] = [
  { id: 's1', name: 'Sri Clinic', city: 'Erode', planId: 'pro', durationMonths: 12, expiryOffset: 97, users: 4, messagesUsed: 820 },
  { id: 's2', name: 'Kumar Clinic', city: 'Salem', planId: 'basic', durationMonths: 3, expiryOffset: -7, users: 2, messagesUsed: 95 }, // last day of grace
  { id: 's3', name: 'Sample Clinic A', city: 'Coimbatore', planId: 'basic', durationMonths: 3, expiryOffset: 77, users: 2, messagesUsed: 18, trial: true },
  { id: 's4', name: 'Sample Clinic B', city: 'Madurai', planId: 'pro', durationMonths: 6, expiryOffset: 10, users: 7, messagesUsed: 862 },
  { id: 's5', name: 'Sample Clinic C', city: 'Tiruppur', planId: 'basic', durationMonths: 12, expiryOffset: 25, users: 3, messagesUsed: 140 },
  { id: 's6', name: 'Sample Clinic D', city: 'Karur', planId: 'basic', durationMonths: 3, expiryOffset: -56, users: 2, messagesUsed: 211 },
  { id: 's7', name: 'Sample Clinic E', city: 'Namakkal', planId: 'pro', durationMonths: 12, expiryOffset: 197, users: 4, messagesUsed: 302, suspended: true },
  // Boundary cases for the quick filters and status rules:
  { id: 's8', name: 'Sample Clinic F', city: 'Trichy', planId: 'pro', durationMonths: 6, expiryOffset: 0, users: 3, messagesUsed: 410 }, // expires today
  { id: 's9', name: 'Sample Clinic G', city: 'Vellore', planId: 'basic', durationMonths: 3, expiryOffset: 15, users: 2, messagesUsed: 60 }, // exactly 15 days
  { id: 's10', name: 'Sample Clinic H', city: 'Salem', planId: 'pro', durationMonths: 12, expiryOffset: 30, users: 5, messagesUsed: 150 }, // exactly 30 days
  { id: 's11', name: 'Sample Clinic I', city: 'Thanjavur', planId: 'basic', durationMonths: 6, expiryOffset: 31, users: 2, messagesUsed: 300 }, // 31 days, quota fully used
  { id: 's12', name: 'Sample Clinic J', city: 'Erode', planId: 'basic', durationMonths: 3, expiryOffset: -8, users: 2, messagesUsed: 40 }, // one day past grace
  { id: 's13', name: 'Sample Clinic K', city: 'Dindigul', planId: 'pro', durationMonths: 6, expiryOffset: -20, users: 3, messagesUsed: 90, readOnlyAfterGrace: false }, // PROVISIONAL rule: stays Grace
];

let scenario: 'default' | 'empty' = 'default';

/** Dev/test hook: serve an empty clinic list to see the "No clinics yet" state. */
export function setMockScenario(next: 'default' | 'empty'): void {
  scenario = next;
}

export function resetMockData(): void {
  scenario = 'default';
}

export function listPlans(): MockPlan[] {
  return MOCK_PLANS;
}

export function toSummary(c: MockClinic, today: string): ClinicSummary {
  const plan = MOCK_PLANS.find((p) => p.id === c.planId);
  if (!plan) throw new Error(`Mock clinic ${c.id} references unknown plan ${c.planId}`);
  const expiry = addDays(today, c.expiryOffset);
  return {
    id: c.id,
    name: c.name,
    city: c.city,
    planId: plan.id,
    planName: plan.name,
    durationMonths: c.durationMonths,
    expiry,
    daysToExpiry: daysToExpiry(expiry, today),
    status: computeStatus({ expiry, suspended: !!c.suspended, trial: !!c.trial, graceDays: c.graceDays ?? plan.graceDays, readOnlyAfterGrace: c.readOnlyAfterGrace ?? true }, today),
    users: c.users,
    messagesUsed: c.messagesUsed,
    messagesIncluded: plan.messages,
  };
}

export function allClinicSummaries(): ClinicSummary[] {
  if (scenario === 'empty') return [];
  const today = getMockToday();
  return SEED.map((c) => toSummary(c, today));
}
