import { z } from 'zod';

/** One record of a completed change. Written by the SERVER; the browser never creates audit entries. */
export const auditEntrySchema = z.object({
  id: z.string(),
  /** ISO 8601 instant. */
  at: z.string(),
  actor: z.string(),
  /** Stable clinic id, or null for platform-wide actions such as plan changes. */
  clinicId: z.string().nullable(),
  /** Clinic name as it was when the action happened (for display only; filter by clinicId). */
  clinicName: z.string().nullable(),
  action: z.string(),
});
export type AuditEntry = z.infer<typeof auditEntrySchema>;

export const auditPageSchema = z.object({
  items: z.array(auditEntrySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});
export type AuditPage = z.infer<typeof auditPageSchema>;

export const AUDIT_PAGE_SIZE = 10;
/** Filter value meaning "only platform-wide entries (no clinic)". */
export const PLATFORM_SCOPE = 'platform';
