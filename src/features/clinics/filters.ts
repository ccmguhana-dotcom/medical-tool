/** Options of the "Status & expiry" select, grouped like the reference. */
export const QUICK_FILTER_GROUPS = [
  {
    label: 'Status',
    options: [
      { value: 'active', label: 'Active' },
      { value: 'trial', label: 'Trial' },
      { value: 'grace', label: 'Grace Period' },
      { value: 'readonly', label: 'Read-only' },
      { value: 'suspended', label: 'Suspended' },
    ],
  },
  {
    label: 'Expiry',
    options: [
      { value: 'expiring', label: 'Expiring' },
      { value: 'exp15', label: 'Expiring within 15 days' },
      { value: 'exp30', label: 'Expiring within 30 days' },
    ],
  },
] as const;

export const QUICK_FILTERS = [{ value: 'all', label: 'All Clinics' }, ...QUICK_FILTER_GROUPS[0].options, ...QUICK_FILTER_GROUPS[1].options] as const;

export type QuickFilter = (typeof QUICK_FILTERS)[number]['value'];

export interface ClinicFilters {
  /** Search text for clinic name, city, phone number or Clinic ID. */
  q: string;
  /** "Status & expiry" filter. */
  show: QuickFilter;
  /** Plan id, or "all". */
  plan: string;
}

export const DEFAULT_FILTERS: ClinicFilters = { q: '', show: 'all', plan: 'all' };

const QUICK_VALUES = new Set<string>(QUICK_FILTERS.map((f) => f.value));
export const isQuickFilter = (value: string): value is QuickFilter => QUICK_VALUES.has(value);

/** The search text can be a phone number, so it is kept in page memory only: never in the URL or browser history. */
export type UrlFilters = Omit<ClinicFilters, 'q'>;

/** Reads filters from the URL. Unknown or malformed values fall back to defaults. */
export function filtersFromSearch(params: URLSearchParams): UrlFilters {
  const show = params.get('show') ?? 'all';
  return {
    show: isQuickFilter(show) ? show : 'all',
    plan: params.get('plan')?.trim() || 'all',
  };
}

/** Writes only non-default filters, keeping URLs short. Unrelated params are preserved; a "q" is always removed. */
export function filtersToSearch(filters: UrlFilters, base: URLSearchParams = new URLSearchParams()): URLSearchParams {
  const next = new URLSearchParams(base);
  for (const key of ['q', 'show', 'plan']) next.delete(key);
  if (filters.show !== 'all') next.set('show', filters.show);
  if (filters.plan !== 'all') next.set('plan', filters.plan);
  return next;
}

export const hasActiveFilters = (f: ClinicFilters): boolean => f.q.trim() !== '' || f.show !== 'all' || f.plan !== 'all';
