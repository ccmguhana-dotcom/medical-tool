import { request } from '@/shared/api/http';
import {
  allowancesInputSchema, changePlanInputSchema, graceInputSchema, onboardInputSchema, renewInputSchema, suspensionInputSchema, topUpInputSchema,
  type AdminCheckInput, type DuplicateCheckInput, type AllowancesInput, type ChangePlanInput, type GraceInput, type OnboardInput, type RenewInput, type TopUpInput,
} from './actionSchemas';
import { adminCheckSchema, clinicDetailSchema, clinicListSchema, duplicateCheckSchema } from './schemas';
import type { ClinicFilters } from './filters';

const path = (id: string, tail = '') => `/clinics/${encodeURIComponent(id)}${tail}`;

/**
 * PROPOSED: GET /clinics?show=&plan=, and POST /clinics/search {q, show, plan} when there is search text.
 * The text may be a phone number, so it goes in the body, never in a URL that servers log.
 * Filter, search and sort by expiry ascending are SERVER logic.
 */
export function fetchClinics(filters: ClinicFilters, signal?: AbortSignal) {
  const q = filters.q.trim();
  const chosen = { show: filters.show === 'all' ? undefined : filters.show, plan: filters.plan === 'all' ? undefined : filters.plan };
  return q
    ? request('/clinics/search', clinicListSchema, { method: 'POST', body: { q, ...chosen }, signal })
    : request('/clinics', clinicListSchema, { query: chosen, signal });
}

/** PROPOSED: GET /clinics/{id} */
export const fetchClinic = (id: string, signal?: AbortSignal) => request(path(id), clinicDetailSchema, { signal });

/** PROPOSED: POST /clinics/duplicate-check and /clinics/admin-identity-check. Read-only; POST keeps contact details out of URLs. */
export const checkDuplicates = (input: DuplicateCheckInput, signal?: AbortSignal) => request('/clinics/duplicate-check', duplicateCheckSchema, { method: 'POST', body: input, signal });
export const checkAdminIdentity = (input: AdminCheckInput, signal?: AbortSignal) => request('/clinics/admin-identity-check', adminCheckSchema, { method: 'POST', body: input, signal });

/*
 * PROPOSED write endpoints. Every one returns the updated clinic, validates on the server (400/409 with `fieldErrors`),
 * and writes the audit record itself. State-changing calls are never GET and carry the CSRF header (see http.ts).
 */
/** POST /clinics → 201. Creates the clinic and its admin invite (the invite email/WhatsApp is the backend's job). */
export const onboardClinic = (input: OnboardInput) => request('/clinics', clinicDetailSchema, { method: 'POST', body: onboardInputSchema.parse(input) });
/** POST /clinics/{id}/renewal: manually entered new expiry. */
export const renewClinic = (id: string, input: RenewInput) => request(path(id, '/renewal'), clinicDetailSchema, { method: 'POST', body: renewInputSchema.parse(input) });
/** PUT /clinics/{id}/plan: expiry is NOT changed. */
export const changeClinicPlan = (id: string, input: ChangePlanInput) => request(path(id, '/plan'), clinicDetailSchema, { method: 'PUT', body: changePlanInputSchema.parse(input) });
/** PUT /clinics/{id}/suspension */
export const setClinicSuspension = (id: string, suspended: boolean) => request(path(id, '/suspension'), clinicDetailSchema, { method: 'PUT', body: suspensionInputSchema.parse({ suspended }) });
/** PUT /clinics/{id}/grace */
export const saveClinicGrace = (id: string, input: GraceInput) => request(path(id, '/grace'), clinicDetailSchema, { method: 'PUT', body: graceInputSchema.parse(input) });
/** POST /clinics/{id}/top-ups: a manual record, not a payment. */
export const addClinicTopUp = (id: string, input: TopUpInput) => request(path(id, '/top-ups'), clinicDetailSchema, { method: 'POST', body: topUpInputSchema.parse(input) });
/** PUT /clinics/{id}/overrides: extra allowances and feature overrides (null = inherit from the plan). */
export const saveClinicAllowances = (id: string, input: AllowancesInput) => request(path(id, '/overrides'), clinicDetailSchema, { method: 'PUT', body: allowancesInputSchema.parse(input) });
/** POST /clinics/{id}/admin/resend-invite */
export const resendAdminInvite = (id: string) => request(path(id, '/admin/resend-invite'), clinicDetailSchema, { method: 'POST' });
/** POST /clinics/{id}/admin/reset-access */
export const resetAdminAccess = (id: string) => request(path(id, '/admin/reset-access'), clinicDetailSchema, { method: 'POST' });
