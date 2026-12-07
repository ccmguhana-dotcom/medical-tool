/** DEVELOPMENT MOCK of the server's clinic search/filter/sort. The real backend implements the same contract. */
import type { ClinicSummary } from '@/features/clinics/schemas';
import type { QuickFilter } from '@/features/clinics/filters';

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

export function queryClinics(all: ClinicSummary[], query: ClinicQuery): ClinicSummary[] {
  const needle = (query.q ?? '').trim().toLowerCase();
  const show = query.show ?? 'all';
  return all
    .filter((c) => matchesQuick(c, show))
    .filter((c) => !query.plan || query.plan === 'all' || c.planId === query.plan)
    .filter((c) => !needle || `${c.name} ${c.city}`.toLowerCase().includes(needle))
    .sort((a, b) => a.expiry.localeCompare(b.expiry) || a.name.localeCompare(b.name));
}
