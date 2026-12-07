import { z } from 'zod';
import { durationSchema, featureFlagsSchema, FEATURE_KEYS, type FeatureKey } from '@/features/plans/schemas';

export const CLINIC_STATUSES = ['Trial', 'Active', 'Expiring', 'Grace', 'Read-only', 'Suspended'] as const;
export const clinicStatusSchema = z.enum(CLINIC_STATUSES);
export type ClinicStatus = z.infer<typeof clinicStatusSchema>;

export const dateOnlySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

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
  expiry: dateOnlySchema,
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

export const ADMIN_ROLES = ['Doctor', 'Admin-only'] as const;
export const adminRoleSchema = z.enum(ADMIN_ROLES);
export type AdminRole = z.infer<typeof adminRoleSchema>;

export const INVITE_STATES = ['pending', 'reset_pending'] as const;

/** GET /clinics/{id}. Everything the detail view shows, computed by the server. */
export const clinicDetailSchema = clinicSummarySchema.extend({
  address: z.string(),
  phone: z.string(),
  plan: z.object({ id: z.string(), name: z.string(), active: z.boolean() }),
  startDate: dateOnlySchema,
  suspended: z.boolean(),
  trial: z.boolean(),
  graceDays: z.number().int().nonnegative(),
  readOnlyAfterGrace: z.boolean(),
  storageGb: z.number().int().nonnegative(),
  /** Terms the clinic holds from its plan. Edits to a plan do NOT change these (provisional policy, see docs/open-decisions.md). */
  maxDoctors: z.number().int().nonnegative(),
  maxOtherUsers: z.number().int().nonnegative(),
  extraDoctors: z.number().int().nonnegative(),
  extraOtherUsers: z.number().int().nonnegative(),
  /** Per-feature override. Missing key = inherit from the plan. */
  overrides: featureFlagsSchema.partial(),
  planFeatures: featureFlagsSchema,
  effectiveFeatures: featureFlagsSchema,
  topUps: z.array(z.object({ id: z.string(), size: z.number().int().positive(), amountPaise: z.number().int().nonnegative(), date: dateOnlySchema })),
  topUpTotal: z.number().int().nonnegative(),
  admin: z.object({
    name: z.string(),
    phone: z.string(),
    email: z.string(),
    role: adminRoleSchema,
    inviteState: z.enum(INVITE_STATES),
    /** True while no real email/WhatsApp is sent (development mock). */
    inviteSimulated: z.boolean(),
  }),
});
export type ClinicDetail = z.infer<typeof clinicDetailSchema>;

export const featureOverrideValue = (c: Pick<ClinicDetail, 'overrides'>, key: FeatureKey): 'inherit' | 'enabled' | 'disabled' => {
  const v = c.overrides[key];
  return v === undefined ? 'inherit' : v ? 'enabled' : 'disabled';
};
export { FEATURE_KEYS, durationSchema };
