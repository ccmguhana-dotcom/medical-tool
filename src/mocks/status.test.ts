import { computeStatus, type StatusInput } from './status';

const TODAY = '2026-12-05';
const base: StatusInput = { expiry: '2027-06-01', suspended: false, trial: false, graceDays: 7, readOnlyAfterGrace: true };
const status = (over: Partial<StatusInput>) => computeStatus({ ...base, ...over }, TODAY);

describe('computeStatus', () => {
  it('is Active far from expiry', () => expect(status({})).toBe('Active'));
  it('is Expiring from 30 days out, including the boundary', () => {
    expect(status({ expiry: '2027-01-04' })).toBe('Expiring'); // +30
    expect(status({ expiry: '2027-01-05' })).toBe('Active'); // +31
    expect(status({ expiry: TODAY })).toBe('Expiring'); // expires today still counts as valid
  });
  it('is Trial when flagged and not expired', () => {
    expect(status({ trial: true })).toBe('Trial');
    expect(status({ trial: true, expiry: '2026-12-20' })).toBe('Trial'); // Trial outranks Expiring
  });
  it('is Grace for graceDays after expiry, then Read-only', () => {
    expect(status({ expiry: '2026-12-04' })).toBe('Grace'); // 1 day ago
    expect(status({ expiry: '2026-11-28' })).toBe('Grace'); // 7 days ago = last grace day
    expect(status({ expiry: '2026-11-27' })).toBe('Read-only'); // 8 days ago
  });
  it('stays in Grace when read-only-after-grace is OFF (provisional prototype rule)', () => {
    expect(status({ expiry: '2026-06-01', readOnlyAfterGrace: false })).toBe('Grace');
  });
  it('lets Suspended outrank everything', () => {
    expect(status({ suspended: true })).toBe('Suspended');
    expect(status({ suspended: true, trial: true, expiry: '2026-01-01' })).toBe('Suspended');
  });
  it('an expired trial is Grace/Read-only, not Trial', () => {
    expect(status({ trial: true, expiry: '2026-12-01' })).toBe('Grace');
    expect(status({ trial: true, expiry: '2026-10-01' })).toBe('Read-only');
  });
});
