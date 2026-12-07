/** DEVELOPMENT MOCK ONLY. The mock server's "today" (date-only), configurable via VITE_MOCK_TODAY or setMockToday(). */
import { getEnv } from '@/app/env';
import { localToday, parseDateOnly } from '@/shared/lib/date';

let override: string | null = null;

export function setMockToday(date: string | null): void {
  if (date !== null && !parseDateOnly(date)) throw new RangeError(`Invalid date: ${date}`);
  override = date;
}

export function getMockToday(): string {
  return override ?? getEnv().mockToday ?? localToday();
}
