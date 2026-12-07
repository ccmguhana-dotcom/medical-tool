/**
 * DEVELOPMENT MOCK of server-side logic. In production the Spring Boot backend owns this calculation
 * and the browser only displays the result. All inputs are date-only values.
 *
 * Precedence (preserved from the prototype):
 *   Suspended > (expired: Grace | Read-only) > Trial > Expiring (<= 30 days) > Active
 *
 * PROVISIONAL: when `readOnlyAfterGrace` is OFF, an expired clinic stays in Grace indefinitely.
 * This is how the prototype behaves; it must be confirmed before production (see docs/open-decisions.md).
 */
import { daysBetween } from '@/shared/lib/date';
import type { ClinicStatus } from '@/features/clinics/schemas';

export interface StatusInput {
  expiry: string;
  suspended: boolean;
  trial: boolean;
  graceDays: number;
  readOnlyAfterGrace: boolean;
}

export const EXPIRING_WINDOW_DAYS = 30;

export const daysToExpiry = (expiry: string, today: string): number => daysBetween(today, expiry);

export function computeStatus(clinic: StatusInput, today: string): ClinicStatus {
  if (clinic.suspended) return 'Suspended';
  const days = daysToExpiry(clinic.expiry, today);
  if (days < 0) return -days <= clinic.graceDays || !clinic.readOnlyAfterGrace ? 'Grace' : 'Read-only';
  if (clinic.trial) return 'Trial';
  if (days <= EXPIRING_WINDOW_DAYS) return 'Expiring';
  return 'Active';
}
