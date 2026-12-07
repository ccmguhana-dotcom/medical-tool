import { addDays, addMonths, daysBetween, formatDate, localToday, parseDateOnly, relativeDaysText } from './date';

describe('date-only helpers', () => {
  it('formats dates without shifting the day, whatever the timezone', () => {
    expect(formatDate('2026-12-31')).toBe('31 Dec 2026');
    expect(formatDate('2027-01-01')).toBe('1 Jan 2027');
    expect(formatDate('2027-03-12')).toBe('12 Mar 2027');
  });
  it('shows an em dash for missing or invalid dates', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('2026-02-30')).toBe('—');
    expect(formatDate('12/03/2027')).toBe('—');
  });
  it('rejects impossible calendar dates', () => {
    expect(parseDateOnly('2026-02-29')).toBeNull();
    expect(parseDateOnly('2028-02-29')).toEqual({ y: 2028, m: 2, d: 29 });
  });
  it('counts whole days across month, year and leap boundaries', () => {
    expect(daysBetween('2026-12-05', '2026-12-05')).toBe(0);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2026-12-05', '2026-11-28')).toBe(-7);
  });
  it('adds days', () => {
    expect(addDays('2026-12-05', 30)).toBe('2027-01-04');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });
  it('derives local today as a date-only string', () => {
    expect(localToday(new Date(2026, 11, 5, 23, 59))).toBe('2026-12-05');
    expect(localToday(new Date(2026, 0, 2, 0, 1))).toBe('2026-01-02');
  });
  it('words relative days like the prototype', () => {
    expect(relativeDaysText(0)).toBe('Today');
    expect(relativeDaysText(1)).toBe('1 day left');
    expect(relativeDaysText(30)).toBe('30 days left');
    expect(relativeDaysText(31)).toBe('31 days left');
    expect(relativeDaysText(-1)).toBe('1 day ago');
    expect(relativeDaysText(-56)).toBe('56 days ago');
  });

  it('adds calendar months with month-end handling and no timezone drift', () => {
    expect(addMonths('2026-12-05', 3)).toBe('2027-03-05');
    expect(addMonths('2026-12-05', 12)).toBe('2027-12-05');
    expect(addMonths('2026-08-31', 6)).toBe('2027-02-28'); // short month: last day
    expect(addMonths('2027-11-30', 3)).toBe('2028-02-29'); // leap year
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29');
    expect(addMonths('2026-01-31', 3)).toBe('2026-04-30');
    expect(addMonths('2026-03-31', -1)).toBe('2026-02-28');
  });
});
