import { request } from '@/shared/api/http';
import { planOptionsSchema } from './schemas';

/** PROPOSED: GET /plans */
export const fetchPlanOptions = (signal?: AbortSignal) => request('/plans', planOptionsSchema, { signal });
