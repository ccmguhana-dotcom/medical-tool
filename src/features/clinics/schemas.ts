import { z } from 'zod';

export const CLINIC_STATUSES = ['Trial', 'Active', 'Expiring', 'Grace', 'Read-only', 'Suspended'] as const;
export const clinicStatusSchema = z.enum(CLINIC_STATUSES);
export type ClinicStatus = z.infer<typeof clinicStatusSchema>;

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/**
 * PROPOSED contract (no backend yet). `status` and `daysToExpiry` are computed by the server
 * from date-only values, so the browser never needs a "today" and the backend stays authoritative.
 */
export const clinicSummarySchema = z.object({
  id: z.string(),
  name: z.string(),
  city: z.string(),
  planId: z.string(),
  planName: z.string(),
  durationMonths: z.number().int().positive(),
  expiry: dateOnly,
  daysToExpiry: z.number().int(),
  status: clinicStatusSchema,
  users: z.number().int().nonnegative(),
  messagesUsed: z.number().int().nonnegative(),
  messagesIncluded: z.number().int().nonnegative(),
});
export type ClinicSummary = z.infer<typeof clinicSummarySchema>;

export const clinicListSchema = z.object({
  items: z.array(clinicSummarySchema),
  /** Number of clinics before any filter, for "Showing X of Y". */
  total: z.number().int().nonnegative(),
});
export type ClinicList = z.infer<typeof clinicListSchema>;
