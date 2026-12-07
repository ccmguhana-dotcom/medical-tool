/**
 * Subscription dates are DATE-ONLY values ("2026-12-05"), never instants.
 * All arithmetic is done on UTC calendar days, so the user's timezone can never shift a date.
 */
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDateOnly(value: string): { y: number; m: number; d: number } | null {
  const match = DATE_ONLY.exec(value);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return null;
  return { y, m, d };
}

function toUtcMs(value: string): number {
  const p = parseDateOnly(value);
  if (!p) throw new RangeError(`Invalid date-only value: ${value}`);
  return Date.UTC(p.y, p.m - 1, p.d);
}

/** Whole calendar days from `from` to `to` (positive when `to` is later). */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtcMs(to) - toUtcMs(from)) / 86_400_000);
}

export function addDays(value: string, days: number): string {
  return new Date(toUtcMs(value) + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Adds calendar months to a date-only value. If the target month is shorter, the last day of that
 * month is used (31 Jan + 1 month = 28/29 Feb; 31 Aug + 6 months = 28/29 Feb). Never shifts by timezone.
 */
export function addMonths(value: string, months: number): string {
  const p = parseDateOnly(value);
  if (!p) throw new RangeError(`Invalid date-only value: ${value}`);
  const lastDay = new Date(Date.UTC(p.y, p.m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(p.y, p.m - 1 + months, Math.min(p.d, lastDay))).toISOString().slice(0, 10);
}

/** Today's calendar date in the user's local timezone, as a date-only string. */
export function localToday(now: Date = new Date()): string {
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${mm}-${dd}`;
}

const formatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** "12 Mar 2027". Returns an em dash for empty or invalid input. */
export function formatDate(value: string | null | undefined): string {
  if (!value || !parseDateOnly(value)) return '—';
  return formatter.format(new Date(toUtcMs(value)));
}

/** Relative text under the expiry date, as in the reference: "Today", "12 days left", "7 days ago". */
export function relativeDaysText(days: number): string {
  if (days === 0) return 'Today';
  if (days > 0) return `${days} ${days === 1 ? 'day' : 'days'} left`;
  const ago = -days;
  return `${ago} ${ago === 1 ? 'day' : 'days'} ago`;
}

const dateTimeFormatter = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' });

/** Audit timestamps are instants (ISO 8601). Shown in India Standard Time so every admin sees the same text. */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : `${dateTimeFormatter.format(d)} IST`;
}

const numberFormatter = new Intl.NumberFormat('en-IN');
export const formatNumber = (n: number): string => numberFormatter.format(n);
