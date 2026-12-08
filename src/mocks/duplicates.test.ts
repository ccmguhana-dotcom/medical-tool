import { setMockToday } from './clock';
import { seedClinicId as sid } from './db';
import * as svc from './service';

const input = (over: Record<string, unknown> = {}) => ({
  name: 'Green Valley Clinic', city: 'Erode', address: '12 Main Road', phone: '0424 2345678', hasPharmacy: false,
  planId: 'pro', durationMonths: 6, startDate: '2026-12-05',
  admin: { name: 'Sample Admin', mobile: '9876543210', email: 'new@example.com', role: 'Doctor' },
  ...over,
});
const admin = (over: Record<string, string>) => ({ ...input().admin, ...over });
/** Kumar Clinic (expired, in grace) exactly as registered, with different formatting. */
const kumar = { name: 'KUMAR  clinic.', phone: '+91 424 2000001', city: 'salem', address: 'Sample address - Salem' };
const actions = () => svc.queryAudit({ clinicId: null, platformOnly: false, page: 1, pageSize: 50 }).items.map((e) => e.action);
const failure = (fn: () => unknown) => {
  try {
    fn();
  } catch (error) {
    return error as { code: string; fieldErrors: Record<string, string> };
  }
  throw new Error('Expected a failure');
};

describe('duplicate protection (mock server)', () => {
  beforeEach(() => setMockToday('2026-12-05'));

  it('blocks a confirmed duplicate, even of an expired clinic and even if "reviewed"', () => {
    const [match] = svc.checkDuplicates(kumar).matches;
    expect(match).toMatchObject({ clinicCode: 'CLN-000002', confirmed: true, status: 'Grace' });
    expect(failure(() => svc.onboardClinic(input({ ...kumar, reviewedDuplicateIds: [sid(2)] }))).code).toBe('DUPLICATE_CLINIC');
    expect(svc.allClinicSummaries()).toHaveLength(13);
  });

  it('allows the same name at another location only after review, and records the decision', () => {
    const body = input({ name: 'Kumar Clinic' });
    expect(failure(() => svc.onboardClinic(body)).code).toBe('DUPLICATE_REVIEW_REQUIRED');
    const created = svc.onboardClinic({ ...body, reviewedDuplicateIds: [sid(2)] });
    expect(created.clinicCode).toBe('CLN-000014');
    expect(actions()).toContain('Duplicate review: registered as a different clinic from Kumar Clinic (CLN-000002), same name');
  });

  it('does not block a shared phone number once reviewed', () => {
    const body = input({ phone: '04242000001' });
    expect(failure(() => svc.onboardClinic(body)).code).toBe('DUPLICATE_REVIEW_REQUIRED');
    svc.onboardClinic({ ...body, reviewedDuplicateIds: [sid(2)] });
    expect(actions().some((a) => a.includes('same phone number'))).toBe(true);
  });

  it('blocks a repeated submission of the same clinic', () => {
    svc.onboardClinic(input());
    expect(failure(() => svc.onboardClinic(input())).code).toBe('DUPLICATE_CLINIC');
    expect(svc.allClinicSummaries()).toHaveLength(14);
  });

  it('blocks an exact duplicate of a one-letter clinic name', () => {
    svc.onboardClinic(input({ name: 'A' }));
    expect(failure(() => svc.onboardClinic(input({ name: 'a' }))).code).toBe('DUPLICATE_CLINIC');
  });

  it('reports and rejects an admin email or mobile that already has an account', () => {
    expect(svc.checkAdminIdentity({ email: 'ADMIN1@example.com', mobile: '9000000002' }).conflicts).toMatchObject([
      { field: 'email', clinicCode: 'CLN-000001' },
      { field: 'mobile', clinicCode: 'CLN-000002' },
    ]);
    expect(failure(() => svc.onboardClinic(input({ admin: admin({ mobile: '9000000002' }) }))).fieldErrors['admin.mobile']).toBeDefined();
    expect(failure(() => svc.onboardClinic(input({ admin: admin({ email: 'admin1@example.com' }) }))).fieldErrors['admin.email']).toBeDefined();
  });

  it('requires a pharmacy answer', () => {
    expect(failure(() => svc.onboardClinic(input({ hasPharmacy: undefined }))).fieldErrors.hasPharmacy).toBe('Choose Yes or No.');
  });

  it('enables inventory only for a pharmacy on a plan that includes it', () => {
    expect(svc.onboardClinic(input({ hasPharmacy: true }))).toMatchObject({ hasPharmacy: true, inventoryEnabled: true });
  });

  it('needs an acknowledgement for a pharmacy on a plan without inventory, and keeps it off after an upgrade', () => {
    const body = input({ hasPharmacy: true, planId: 'basic' });
    expect(failure(() => svc.onboardClinic(body)).fieldErrors.inventoryAcknowledged).toBeDefined();
    const created = svc.onboardClinic({ ...body, inventoryAcknowledged: true });
    expect(created.inventoryEnabled).toBe(false);
    expect(svc.changePlan(created.id, { planId: 'pro', durationMonths: 6 }).inventoryEnabled).toBe(false); // not switched on automatically
  });

  it('keeps inventory off without a pharmacy, even on a plan or override that includes it', () => {
    const created = svc.onboardClinic(input());
    expect(created.inventoryEnabled).toBe(false);
    const after = svc.saveAllowances(created.id, { extraDoctors: 0, extraOtherUsers: 0, overrides: { inventory: true, vitals: null, results: null, followup: null } });
    expect(after.inventoryEnabled).toBe(false);
  });

  it('switches inventory off while the plan does not permit it', () => {
    expect(svc.getClinicDetail(sid(1)).inventoryEnabled).toBe(true);
    expect(svc.changePlan(sid(1), { planId: 'basic', durationMonths: 12 }).inventoryEnabled).toBe(false);
    expect(svc.changePlan(sid(1), { planId: 'pro', durationMonths: 12 }).inventoryEnabled).toBe(true);
  });
});
