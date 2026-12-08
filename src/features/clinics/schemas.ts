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
/** Customer-facing Clinic ID (CLN-000001). Allocated by the SERVER on creation; never sent by the browser, never changed. */
export const clinicCodeSchema = z.string().regex(/^CLN-\d{6,}$/);

export const clinicSummarySchema = z.object({
  /** Internal primary key (UUID). Used in API paths and as the tenant `clinic_id` on every related record. */
  id: z.string(),
  clinicCode: clinicCodeSchema,
  name: z.string(),
  city: z.string(),
  /** Clinic contact number (clinic-level information, used for search). */
  phone: z.string(),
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

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = { Doctor: 'Doctor + Admin', 'Admin-only': 'Admin Only' };

/** An existing clinic that may be the one being onboarded. */
export const duplicateMatchSchema = z.object({
  id: z.string(),
  clinicCode: clinicCodeSchema,
  name: z.string(),
  city: z.string(),
  address: z.string(),
  phone: z.string(),
  status: clinicStatusSchema,
  daysToExpiry: z.number().int(),
  nameMatch: z.enum(['name', 'similarName']).nullable(),
  samePhone: z.boolean(),
  /** Same name, phone and physical address: creation is blocked. */
  confirmed: z.boolean(),
});
export type DuplicateMatch = z.infer<typeof duplicateMatchSchema>;
export const duplicateCheckSchema = z.object({ matches: z.array(duplicateMatchSchema) });

/** A phone/email already used by an account. Clinic and role only: never credentials or clinical data. */
export const adminConflictSchema = z.object({ field: z.enum(['email', 'mobile']), clinicId: z.string(), clinicCode: clinicCodeSchema, clinicName: z.string(), role: adminRoleSchema });
export type AdminConflict = z.infer<typeof adminConflictSchema>;
export const adminCheckSchema = z.object({ conflicts: z.array(adminConflictSchema) });

/** Matches that need an explicit "This is a Different Clinic" before registration. A merely similar name does not. */
export const needsReview = (m: DuplicateMatch) => !m.confirmed && (m.samePhone || m.nameMatch === 'name');

export const INVITE_STATES = ['pending', 'reset_pending'] as const;

/** GET /clinics/{id}. Everything the detail view shows, computed by the server. */
export const clinicDetailSchema = clinicSummarySchema.extend({
  address: z.string(),
  /** Whether the clinic physically runs a pharmacy. */
  hasPharmacy: z.boolean(),
  /** Whether the Inventory & Medicine Billing module is on: needs the clinic's setting AND the plan's permission. */
  inventoryEnabled: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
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
