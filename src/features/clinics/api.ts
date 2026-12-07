import { request } from '@/shared/api/http';
import { clinicListSchema, clinicSummarySchema } from './schemas';
import type { ClinicFilters } from './filters';

/** PROPOSED: GET /clinics?q=&show=&plan=  (sorted by expiry ascending on the server) */
export function fetchClinics(filters: ClinicFilters, signal?: AbortSignal) {
  return request('/clinics', clinicListSchema, {
    query: { q: filters.q.trim(), show: filters.show === 'all' ? undefined : filters.show, plan: filters.plan === 'all' ? undefined : filters.plan },
    signal,
  });
}

/** PROPOSED: GET /clinics/{id} */
export function fetchClinic(id: string, signal?: AbortSignal) {
  return request(`/clinics/${encodeURIComponent(id)}`, clinicSummarySchema, { signal });
}
