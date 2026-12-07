import { z } from 'zod';

/** Phase 1 only needs plan names for the Clinics plan filter. The full plan model arrives with the Plans feature. */
export const planOptionSchema = z.object({ id: z.string(), name: z.string(), active: z.boolean() });
export type PlanOption = z.infer<typeof planOptionSchema>;
export const planOptionsSchema = z.object({ items: z.array(planOptionSchema) });
