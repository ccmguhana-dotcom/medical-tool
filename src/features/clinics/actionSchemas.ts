import { z } from 'zod';
import { parseDateOnly } from '@/shared/lib/date';
import { parseRupeesToPaise } from '@/shared/lib/money';
import { durationSchema, FEATURE_KEYS, type FeatureKey } from '@/features/plans/schemas';
import { adminRoleSchema, dateOnlySchema } from './schemas';

/* ============ Request bodies (shared by the client and the dev mock; the real backend validates its own) ============ */

const trimmed = (label: string, max: number) => z.string().trim().min(1, `Enter ${label}.`).max(max, `Use at most ${max} characters.`);

export const CLINIC_PHONE = /^[+]?[\d\s()-]{7,18}$/;
export const INDIAN_MOBILE = /^[6-9]\d{9}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const onboardInputSchema = z.object({
  name: trimmed('the clinic name', 120),
  phone: z.string().trim().regex(CLINIC_PHONE, 'Enter a valid phone number.'),
  city: trimmed('the city', 80),
  address: trimmed('the address', 300),
  hasPharmacy: z.boolean({ error: 'Choose Yes or No.' }),
  /** The clinic has a pharmacy, the plan has no inventory module, and that was accepted. */
  inventoryAcknowledged: z.boolean().default(false),
  /** Existing clinics the admin confirmed are different from this one. */
  reviewedDuplicateIds: z.array(z.string()).default([]),
  planId: z.string().min(1, 'Select a plan.'),
  durationMonths: durationSchema,
  startDate: dateOnlySchema.refine((v) => parseDateOnly(v) !== null, 'Choose a valid start date.'),
  admin: z.object({
    name: trimmed('the admin name', 120),
    mobile: z.string().regex(INDIAN_MOBILE, 'Enter a 10-digit Indian mobile number.'),
    email: z.string().trim().max(160).regex(EMAIL, 'Enter a valid email address.'),
    role: adminRoleSchema,
  }),
});
export type OnboardInput = z.input<typeof onboardInputSchema>;

/** Sent in a POST body, never in a URL. Fields may be partly typed. */
export const duplicateCheckInputSchema = z.object({ name: z.string().max(120), phone: z.string().max(40), city: z.string().max(80), address: z.string().max(300) });
export type DuplicateCheckInput = z.infer<typeof duplicateCheckInputSchema>;
export const adminCheckInputSchema = z.object({ email: z.string().max(160), mobile: z.string().max(20) });
export type AdminCheckInput = z.infer<typeof adminCheckInputSchema>;

export const renewInputSchema = z.object({ durationMonths: durationSchema, newExpiry: dateOnlySchema });
export type RenewInput = z.infer<typeof renewInputSchema>;

export const changePlanInputSchema = z.object({ planId: z.string().min(1), durationMonths: durationSchema });
export type ChangePlanInput = z.infer<typeof changePlanInputSchema>;

export const suspensionInputSchema = z.object({ suspended: z.boolean() });
export const graceInputSchema = z.object({ graceDays: z.number().int().min(0).max(365), readOnlyAfterGrace: z.boolean() });
export type GraceInput = z.infer<typeof graceInputSchema>;

export const topUpInputSchema = z.object({
  size: z.number().int().min(1).max(10_000_000),
  amountPaise: z.number().int().min(0).max(99_999_999_99),
  date: dateOnlySchema,
});
export type TopUpInput = z.infer<typeof topUpInputSchema>;

/** null = inherit from the plan. */
export const allowancesInputSchema = z.object({
  extraDoctors: z.number().int().min(0).max(1000),
  extraOtherUsers: z.number().int().min(0).max(1000),
  overrides: z.object({ inventory: z.boolean().nullable(), vitals: z.boolean().nullable(), results: z.boolean().nullable(), followup: z.boolean().nullable() }),
});
export type AllowancesInput = z.infer<typeof allowancesInputSchema>;

/* ============ Form schemas (strings in, validated here, converted by the toXxx helpers) ============ */

const whole = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter ${label}.`)
    .refine((v) => /^\d+$/.test(v), 'Use a whole number.')
    .refine((v) => !/^\d+$/.test(v) || (Number(v) >= min && Number(v) <= max), `Enter a number from ${min} to ${max.toLocaleString('en-IN')}.`);

const validDate = (label: string) =>
  z.string().min(1, `Choose ${label}.`).refine((v) => parseDateOnly(v) !== null, `Choose a valid date.`);

export const onboardFormSchema = z.object({
  name: trimmed('the clinic name', 120),
  phone: z.string().trim().min(1, 'Enter the clinic phone number.').regex(CLINIC_PHONE, 'Enter a valid phone number, for example 0424 2000000.'),
  city: trimmed('the city', 80),
  address: trimmed('the address', 300),
  pharmacy: z.string().refine((v) => v === 'yes' || v === 'no', 'Choose Yes or No.'),
  inventoryAck: z.boolean(),
  planId: z.string().min(1, 'Select a plan.'),
  durationMonths: z.string().min(1, 'Choose how long the subscription runs.'),
  startDate: validDate('a start date'),
  adminName: trimmed('the admin name', 120),
  adminMobile: z.string().trim().min(1, 'Enter the admin mobile number.').regex(INDIAN_MOBILE, 'Enter a 10-digit Indian mobile number.'),
  adminEmail: z.string().trim().min(1, 'Enter the admin email address.').max(160).regex(EMAIL, 'Enter a valid email address.'),
  adminRole: z.string().min(1, 'Choose the admin type.').pipe(adminRoleSchema),
});
/** What the form holds while typing: every field is a string ('' = not chosen yet). */
export interface OnboardFormValues {
  name: string;
  phone: string;
  city: string;
  address: string;
  pharmacy: string;
  inventoryAck: boolean;
  planId: string;
  durationMonths: string;
  startDate: string;
  adminName: string;
  adminMobile: string;
  adminEmail: string;
  adminRole: string;
}
export const ONBOARD_STEP_FIELDS: Array<Array<keyof OnboardFormValues>> = [
  ['name', 'phone', 'city', 'address', 'pharmacy'],
  ['planId', 'durationMonths', 'startDate', 'inventoryAck'],
  ['adminName', 'adminMobile', 'adminEmail', 'adminRole'],
];

export function onboardFormToInput(raw: OnboardFormValues): OnboardInput {
  const v = onboardFormSchema.parse(raw);
  return {
    name: v.name.trim(),
    phone: v.phone.trim(),
    city: v.city.trim(),
    address: v.address.trim(),
    hasPharmacy: v.pharmacy === 'yes',
    planId: v.planId,
    durationMonths: durationSchema.parse(Number(v.durationMonths)),
    startDate: v.startDate,
    admin: { name: v.adminName.trim(), mobile: v.adminMobile.trim(), email: v.adminEmail.trim(), role: v.adminRole },
  };
}

export const renewFormSchema = z.object({ durationMonths: z.string().min(1, 'Choose a duration.'), newExpiry: validDate('the new expiry date') });
export type RenewFormValues = z.infer<typeof renewFormSchema>;

export const changePlanFormSchema = z.object({ planId: z.string().min(1, 'Select a plan.'), durationMonths: z.string().min(1, 'Choose a duration.') });
export type ChangePlanFormValues = z.infer<typeof changePlanFormSchema>;

export const graceFormSchema = z.object({ graceDays: whole('the grace period in days', 0, 365), readOnlyAfterGrace: z.boolean() });
export type GraceFormValues = z.infer<typeof graceFormSchema>;

export const topUpFormSchema = z.object({
  size: whole('the pack size', 1, 10_000_000),
  amount: z
    .string()
    .trim()
    .min(1, 'Enter the amount (0 is allowed).')
    .refine((v) => parseRupeesToPaise(v) !== null, 'Use an amount like 500 or 499.50 (no negatives, at most 2 decimals).'),
  date: validDate('the date'),
});
export type TopUpFormValues = z.infer<typeof topUpFormSchema>;
export const topUpFormToInput = (v: TopUpFormValues): TopUpInput => ({ size: Number(v.size), amountPaise: parseRupeesToPaise(v.amount) ?? 0, date: v.date });

export type OverrideChoice = 'inherit' | 'enabled' | 'disabled';
export interface AllowancesFormValues {
  extraDoctors: string;
  extraOtherUsers: string;
  overrides: Record<FeatureKey, OverrideChoice>;
}
export const allowancesFormSchema = z.object({
  extraDoctors: whole('the extra doctors', 0, 1000),
  extraOtherUsers: whole('the extra other users', 0, 1000),
  overrides: z.object(Object.fromEntries(FEATURE_KEYS.map((k) => [k, z.enum(['inherit', 'enabled', 'disabled'])])) as Record<FeatureKey, z.ZodEnum<{ inherit: 'inherit'; enabled: 'enabled'; disabled: 'disabled' }>>),
});
export function allowancesFormToInput(v: AllowancesFormValues): AllowancesInput {
  const map = (c: OverrideChoice) => (c === 'inherit' ? null : c === 'enabled');
  return {
    extraDoctors: Number(v.extraDoctors),
    extraOtherUsers: Number(v.extraOtherUsers),
    overrides: { inventory: map(v.overrides.inventory), vitals: map(v.overrides.vitals), results: map(v.overrides.results), followup: map(v.overrides.followup) },
  };
}
