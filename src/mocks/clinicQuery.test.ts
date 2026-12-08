import { allClinicSummaries } from './service';
import { queryClinics } from './clinicQuery';
import { setMockToday } from './clock';
import { resetMockData } from './db';

const names = (items: { name: string }[]) => items.map((i) => i.name);

describe('clinic search, filters and ordering (mock server)', () => {
  beforeEach(() => setMockToday('2026-12-05'));
  const all = () => allClinicSummaries();

  it('orders soonest expiry first, including already-expired clinics', () => {
    const expiries = queryClinics(all(), {}).map((c) => c.expiry);
    expect(expiries).toEqual([...expiries].sort());
    expect(queryClinics(all(), {})[0]?.name).toBe('Sample Clinic D'); // -56 days
  });

  it('searches clinic name, case-insensitively', () => {
    expect(names(queryClinics(all(), { q: 'KUMAR' }))).toEqual(['Kumar Clinic']);
  });
  it('searches city', () => {
    expect(names(queryClinics(all(), { q: 'salem' })).sort()).toEqual(['Kumar Clinic', 'Sample Clinic H']);
  });
  it('searches Clinic ID, in full or in part, case-insensitively', () => {
    expect(names(queryClinics(all(), { q: 'CLN-000002' }))).toEqual(['Kumar Clinic']);
    expect(names(queryClinics(all(), { q: 'cln-000001' }))).toEqual(['Sri Clinic']);
    expect(names(queryClinics(all(), { q: '000002' }))).toContain('Kumar Clinic'); // digits can also match a phone number
  });
  it('does not match digits that only exist because of the added +91', () => {
    expect(queryClinics(all(), { q: '9142' })).toEqual([]); // every sample number is +91 4242…
    expect(queryClinics(all(), { q: '+91 424' })).toHaveLength(all().length);
  });
  it('searches phone numbers however they are formatted', () => {
    for (const q of ['0424 2000001', '04242000001', '+91 424 200 0001', '+91-4242000001']) {
      expect(names(queryClinics(all(), { q }))).toEqual(['Kumar Clinic']);
    }
  });
  it('trims the search text and ignores blank search', () => {
    expect(queryClinics(all(), { q: '  erode ' })).toHaveLength(2);
    expect(queryClinics(all(), { q: '   ' })).toHaveLength(all().length);
  });
  it('returns nothing for an unmatched search', () => {
    expect(queryClinics(all(), { q: 'zzz' })).toEqual([]);
  });

  describe('quick filters and date boundaries', () => {
    it('exp15 includes today and day 15 but not day 16 or past expiries', () => {
      const result = queryClinics(all(), { show: 'exp15' });
      expect(names(result)).toEqual(['Sample Clinic F', 'Sample Clinic B', 'Sample Clinic G']); // 0, 10, 15
    });
    it('exp30 includes day 30 but not day 31', () => {
      const result = names(queryClinics(all(), { show: 'exp30' }));
      expect(result).toContain('Sample Clinic H'); // +30
      expect(result).not.toContain('Sample Clinic I'); // +31
    });
    it('grace shows only Grace clinics (last grace day in, one day later out)', () => {
      const result = names(queryClinics(all(), { show: 'grace' }));
      expect(result).toContain('Kumar Clinic'); // -7
      expect(result).toContain('Sample Clinic K'); // read-only OFF
      expect(result).not.toContain('Sample Clinic J'); // -8
    });
    it('readonly shows only Read-only clinics', () => {
      expect(names(queryClinics(all(), { show: 'readonly' }))).toEqual(['Sample Clinic D', 'Sample Clinic J']);
    });
    it('fixture dates follow the configurable mock clock (statuses stay reproducible)', () => {
      const expiryOfF = () => allClinicSummaries().find((c) => c.name === 'Sample Clinic F')?.expiry;
      expect(expiryOfF()).toBe('2026-12-05');
      // The sample data is seeded on first use, from the clock at that moment, then persisted.
      resetMockData();
      setMockToday('2027-01-10');
      expect(expiryOfF()).toBe('2027-01-10');
      expect(names(queryClinics(allClinicSummaries(), { show: 'exp15' }))).toContain('Sample Clinic F');
    });
  });

  it('combines search, quick filter and plan', () => {
    const result = queryClinics(all(), { q: 'sample', show: 'exp30', plan: 'basic' });
    expect(names(result)).toEqual(['Sample Clinic G', 'Sample Clinic C']); // basic, within 30 days
  });
  it('clearing all filters returns everything', () => {
    expect(queryClinics(all(), { q: '', show: 'all', plan: 'all' })).toHaveLength(all().length);
  });
  it('covers every status in the fixtures', () => {
    expect(new Set(all().map((c) => c.status))).toEqual(new Set(['Trial', 'Active', 'Expiring', 'Grace', 'Read-only', 'Suspended']));
  });
});
