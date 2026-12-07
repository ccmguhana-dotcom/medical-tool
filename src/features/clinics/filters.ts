export const QUICK_FILTERS = [
  { value: 'all', label: 'All clinics' },
  { value: 'exp15', label: 'Expiring in 15 days' },
  { value: 'exp30', label: 'Expiring in 30 days' },
  { value: 'grace', label: 'Grace period' },
  { value: 'readonly', label: 'Read-only' },
] as const;

export type QuickFilter = (typeof QUICK_FILTERS)[number]['value'];

export interface ClinicFilters {
  /** Search text for clinic name or city. */
  q: string;
  /** Quick filter ("Show"). */
  show: QuickFilter;
  /** Plan id, or "all". */
  plan: string;
}

export const DEFAULT_FILTERS: ClinicFilters = { q: '', show: 'all', plan: 'all' };

const QUICK_VALUES = new Set<string>(QUICK_FILTERS.map((f) => f.value));
export const isQuickFilter = (value: string): value is QuickFilter => QUICK_VALUES.has(value);

/** Reads filters from the URL. Unknown or malformed values fall back to defaults. */
export function filtersFromSearch(params: URLSearchParams): ClinicFilters {
  const show = params.get('show') ?? 'all';
  return {
    q: (params.get('q') ?? '').trim().slice(0, 100),
    show: isQuickFilter(show) ? show : 'all',
    plan: params.get('plan')?.trim() || 'all',
  };
}

/** Writes only non-default filters, keeping URLs short. Unrelated params are preserved. */
export function filtersToSearch(filters: ClinicFilters, base: URLSearchParams = new URLSearchParams()): URLSearchParams {
  const next = new URLSearchParams(base);
  for (const key of ['q', 'show', 'plan']) next.delete(key);
  const q = filters.q.trim();
  if (q) next.set('q', q);
  if (filters.show !== 'all') next.set('show', filters.show);
  if (filters.plan !== 'all') next.set('plan', filters.plan);
  return next;
}

export const hasActiveFilters = (f: ClinicFilters): boolean => f.q.trim() !== '' || f.show !== 'all' || f.plan !== 'all';
