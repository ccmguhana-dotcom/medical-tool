import { request } from '@/shared/api/http';
import { planSchema, plansResponseSchema, type PlanInput } from './schemas';

/** PROPOSED: GET /plans — every plan, including retired ones (clinics may still use them). */
export const fetchPlans = (signal?: AbortSignal) => request('/plans', plansResponseSchema, { signal });

/** PROPOSED: GET /plans/{id} */
export const fetchPlan = (id: string, signal?: AbortSignal) => request(`/plans/${encodeURIComponent(id)}`, planSchema, { signal });

/** PROPOSED: POST /plans → 201 + the saved plan. Writes a platform-wide audit record on the server. */
export const createPlan = (input: PlanInput) => request('/plans', planSchema, { method: 'POST', body: input });

/** PROPOSED: PUT /plans/{id} → the saved plan. No DELETE endpoint: plans are retired, never deleted. */
export const updatePlan = (id: string, input: PlanInput) => request(`/plans/${encodeURIComponent(id)}`, planSchema, { method: 'PUT', body: input });
