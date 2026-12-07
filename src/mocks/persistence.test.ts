import { STORAGE_KEY, forgetInMemoryDb, getDb, resetMockData } from './db';
import * as svc from './service';

describe('mock fixture persistence (development only)', () => {
  it('keeps changes across a "refresh" (in-memory copy dropped, storage kept)', () => {
    svc.setSuspension('s1', { suspended: true });
    forgetInMemoryDb();
    expect(svc.getClinicDetail('s1').suspended).toBe(true);
    expect(getDb().audit[0]?.action).toBe('Clinic suspended');
  });

  it('stores a versioned snapshot with no credentials', () => {
    svc.getClinicDetail('s1');
    svc.saveGrace('s1', { graceDays: 3, readOnlyAfterGrace: true });
    const raw = localStorage.getItem(STORAGE_KEY)!;
    expect(JSON.parse(raw).version).toBe(1);
    expect(raw).not.toMatch(/password|token|ConsoleDev|secret/i);
  });

  it('falls back to the sample data when stored data is corrupted', () => {
    svc.saveGrace('s1', { graceDays: 3, readOnlyAfterGrace: true });
    localStorage.setItem(STORAGE_KEY, '{not json');
    forgetInMemoryDb();
    expect(svc.getClinicDetail('s1').graceDays).toBe(7);
    expect(getDb().audit).toHaveLength(0);
  });

  it('falls back when the stored version is incompatible or the shape is wrong', () => {
    getDb();
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 99, plans: [], clinics: [], audit: [] }));
    forgetInMemoryDb();
    expect(getDb().clinics).toHaveLength(13);
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, seq: 1, plans: [], clinics: [{ id: 1 }], audit: [] }));
    forgetInMemoryDb();
    expect(getDb().clinics).toHaveLength(13);
  });

  it('can be reset', () => {
    svc.setSuspension('s1', { suspended: true });
    resetMockData();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(svc.getClinicDetail('s1').suspended).toBe(false);
  });
});
