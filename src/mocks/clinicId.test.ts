import { setMockToday } from './clock';
import { forgetInMemoryDb, seedClinicId as sid, STORAGE_KEY } from './db';
import * as svc from './service';

const input = (n: number) => ({
  name: `New Clinic ${n}`, city: 'Erode', address: `${n} Main Road`, phone: `0424 234567${n}`, hasPharmacy: false,
  planId: 'pro', durationMonths: 6, startDate: '2026-12-05',
  admin: { name: 'Sample Admin', mobile: `987654321${n}`, email: `new${n}@example.com`, role: 'Doctor' },
});

describe('Clinic ID (mock server)', () => {
  beforeEach(() => setMockToday('2026-12-05'));

  it('gives the sample clinics unique sequential IDs', () => {
    const codes = svc.allClinicSummaries().map((c) => c.clinicCode).sort();
    expect(codes).toEqual(Array.from({ length: 13 }, (_, i) => `CLN-${String(i + 1).padStart(6, '0')}`));
  });

  it('allocates the next ID on creation and keeps counting after a refresh', () => {
    expect(svc.onboardClinic(input(1)).clinicCode).toBe('CLN-000014');
    forgetInMemoryDb();
    expect(svc.onboardClinic(input(2)).clinicCode).toBe('CLN-000015');
  });

  it('does not use up a number when creation fails', () => {
    expect(() => svc.onboardClinic({ ...input(1), planId: 'starter' })).toThrow();
    expect(() => svc.onboardClinic({ ...input(1), admin: { ...input(1).admin, email: 'admin1@example.com' } })).toThrow();
    expect(svc.onboardClinic(input(1)).clinicCode).toBe('CLN-000014');
  });

  it('ignores any ID sent by the browser', () => {
    const created = svc.onboardClinic({ ...input(1), id: 'mine', clinicCode: 'CLN-999999' });
    expect(created.clinicCode).toBe('CLN-000014');
    expect(created.id).not.toBe('mine');
  });

  it('never reissues a number, even if a clinic record is gone', () => {
    svc.onboardClinic(input(1));
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as { clinics: unknown[] };
    stored.clinics.pop();
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    forgetInMemoryDb();
    expect(svc.onboardClinic(input(2)).clinicCode).toBe('CLN-000015');
  });

  it('picks up a number issued by another tab', () => {
    svc.onboardClinic(input(1));
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY)!) as { lastClinicNumber: number };
    stored.lastClinicNumber = 20;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }));
    expect(svc.onboardClinic(input(2)).clinicCode).toBe('CLN-000021');
  });

  it('keeps the same ID through renewal, plan change, suspension and reactivation', () => {
    const id = sid(1);
    const before = svc.getClinicDetail(id).clinicCode;
    svc.renewClinic(id, { durationMonths: 12, newExpiry: '2028-01-01' });
    svc.changePlan(id, { planId: 'basic', durationMonths: 12 });
    svc.setSuspension(id, { suspended: true });
    svc.setSuspension(id, { suspended: false });
    expect(svc.getClinicDetail(id).clinicCode).toBe(before);
    expect(svc.onboardClinic(input(1)).clinicCode).toBe('CLN-000014');
  });
});
