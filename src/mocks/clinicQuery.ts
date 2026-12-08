/** DEVELOPMENT MOCK of the server's clinic search/filter/sort. The real backend implements the same contract. */
import type { ClinicSummary } from '@/features/clinics/schemas';
import type { QuickFilter } from '@/features/clinics/filters';
import { phoneKey } from '@/shared/lib/identity';

export interface ClinicQuery {
  q?: string;
  show?: QuickFilter;
  plan?: string;
}

function matchesQuick(c: ClinicSummary, show: QuickFilter): boolean {
  switch (show) {
    case 'exp15':
      return c.daysToExpiry >= 0 && c.daysToExpiry <= 15;
    case 'exp30':
      return c.daysToExpiry >= 0 && c.daysToExpiry <= 30;
    case 'active':
      return c.status === 'Active';
    case 'trial':
      return c.status === 'Trial';
    case 'expiring':
      return c.status === 'Expiring';
    case 'grace':
      return c.status === 'Grace';
    case 'readonly':
      return c.status === 'Read-only';
    case 'suspended':
      return c.status === 'Suspended';
    default:
      return true;
  }
}

/** A query made only of phone characters also matches phone numbers, however they were formatted. */
function matchesPhone(phone: string, needle: string): boolean {
  const digits = needle.replace(/\D/g, '');
  if (digits.length < 4 || !/^[+\d\s()./-]+$/.test(needle)) return false;
  const key = phoneKey(phone);
  // Typed with a country code: match from the start of the full number.
  if (/^(\+|00)/.test(needle)) return key.startsWith(`+${digits.replace(/^00/, '')}`) || key === phoneKey(needle);
  // Otherwise never match against the "+91" that normalisation adds.
  const local = key.startsWith('+91') ? [key.slice(3), `0${key.slice(3)}`] : [phone.replace(/\D/g, '')];
  return local.some((n) => n.includes(digits)) || key === phoneKey(needle);
}

export function queryClinics(all: ClinicSummary[], query: ClinicQuery): ClinicSummary[] {
  const needle = (query.q ?? '').trim().toLowerCase();
  const show = query.show ?? 'all';
  return all
    .filter((c) => matchesQuick(c, show))
    .filter((c) => !query.plan || query.plan === 'all' || c.planId === query.plan)
    .filter((c) => !needle || [c.name, c.city, c.clinicCode].some((field) => field.toLowerCase().includes(needle)) || matchesPhone(c.phone, needle))
    .sort((a, b) => a.expiry.localeCompare(b.expiry) || a.name.localeCompare(b.name));
}
