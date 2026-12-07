import { z } from 'zod';
import { paiseToInput, parseRupeesToPaise } from '@/shared/lib/money';

export const DURATIONS = [3, 6, 12] as const;
export type Duration = (typeof DURATIONS)[number];
export const durationSchema = z.union([z.literal(3), z.literal(6), z.literal(12)]);

export const FEATURE_KEYS = ['inventory', 'vitals', 'results', 'followup'] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
export const FEATURE_LABELS: Record<FeatureKey, string> = {
  inventory: 'Inventory & medicine billing',
  vitals: 'Vitals',
  results: 'Test result uploads',
  followup: 'Automatic follow-up reminders',
};
export const featureFlagsSchema = z.object({ inventory: z.boolean(), vitals: z.boolean(), results: z.boolean(), followup: z.boolean() });
export type FeatureFlags = z.infer<typeof featureFlagsSchema>;

export const LIMITS = {
  name: 80,
  description: 200,
  maxUsers: 1000,
  messages: 10_000_000,
  storageGb: 10_000,
  graceDays: 365,
} as const;

const count = (max: number) => z.number().int().min(0).max(max);

/** Body of POST /plans and PUT /plans/{id}. Prices are integer paise. Data export is always on, GST is unavailable, so neither is a field. */
export const planInputSchema = z.object({
  name: z.string().trim().min(1, 'Enter a plan name.').max(LIMITS.name),
  description: z.string().trim().max(LIMITS.description),
  active: z.boolean(),
  durations: z
    .array(z.object({ months: durationSchema, pricePaise: z.number().int().min(0).max(99_999_999_99) }))
    .min(1, 'Offer at least one duration.')
    .refine((d) => new Set(d.map((x) => x.months)).size === d.length, 'Each duration can be offered once.'),
  features: featureFlagsSchema,
  maxDoctors: count(LIMITS.maxUsers),
  maxOtherUsers: count(LIMITS.maxUsers),
  includedMessages: count(LIMITS.messages),
  storageGb: count(LIMITS.storageGb),
  defaultGraceDays: count(LIMITS.graceDays),
  defaultReadOnlyAfterGrace: z.boolean(),
});
export type PlanInput = z.infer<typeof planInputSchema>;

export const planSchema = planInputSchema.extend({ id: z.string() });
export type Plan = z.infer<typeof planSchema>;
export const plansResponseSchema = z.object({ items: z.array(planSchema) });

export const priceFor = (plan: Pick<Plan, 'durations'>, months: number): number | null =>
  plan.durations.find((d) => d.months === months)?.pricePaise ?? null;
export const offeredMonths = (plan: Pick<Plan, 'durations'>): Duration[] => [...plan.durations].map((d) => d.months).sort((a, b) => a - b);

/* ---------- Form (all inputs are strings so that "0" and "" stay different) ---------- */

export interface PlanFormValues {
  name: string;
  description: string;
  active: boolean;
  offered: Record<`m${Duration}`, boolean>;
  prices: Record<`m${Duration}`, string>;
  features: FeatureFlags;
  maxDoctors: string;
  maxOtherUsers: string;
  includedMessages: string;
  storageGb: string;
  defaultGraceDays: string;
  defaultReadOnlyAfterGrace: boolean;
}

export const EMPTY_PLAN_FORM: PlanFormValues = {
  name: '',
  description: '',
  active: true,
  offered: { m3: true, m6: true, m12: true },
  prices: { m3: '', m6: '', m12: '' },
  features: { inventory: false, vitals: false, results: false, followup: false },
  maxDoctors: '',
  maxOtherUsers: '',
  includedMessages: '',
  storageGb: '',
  defaultGraceDays: '',
  defaultReadOnlyAfterGrace: true,
};

const INTEGER = /^\d+$/;
const bool = z.boolean();
const limit = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter ${label} (0 is allowed).`)
    .refine((v) => INTEGER.test(v), 'Use a whole number, 0 or more.')
    .refine((v) => !INTEGER.test(v) || Number(v) <= max, `Cannot be more than ${max.toLocaleString('en-IN')}.`);

export const planFormSchema = z
  .object({
    name: z.string().trim().min(1, 'Enter a plan name.').max(LIMITS.name, `Use at most ${LIMITS.name} characters.`),
    description: z.string().trim().max(LIMITS.description, `Use at most ${LIMITS.description} characters.`),
    active: bool,
    offered: z.object({ m3: bool, m6: bool, m12: bool }),
    prices: z.object({ m3: z.string(), m6: z.string(), m12: z.string() }),
    features: featureFlagsSchema,
    maxDoctors: limit('the maximum doctors', LIMITS.maxUsers),
    maxOtherUsers: limit('the maximum other users', LIMITS.maxUsers),
    includedMessages: limit('the included messages', LIMITS.messages),
    storageGb: limit('the storage allowance', LIMITS.storageGb),
    defaultGraceDays: limit('the default grace days', LIMITS.graceDays),
    defaultReadOnlyAfterGrace: bool,
  })
  .superRefine((v, ctx) => {
    const offered = DURATIONS.filter((m) => v.offered[`m${m}`]);
    if (offered.length === 0) ctx.addIssue({ code: 'custom', path: ['offered'], message: 'Offer at least one duration.' });
    for (const m of offered) {
      const raw = v.prices[`m${m}`];
      if (raw.trim() === '') ctx.addIssue({ code: 'custom', path: ['prices', `m${m}`], message: 'Enter a price (0 is allowed).' });
      else if (parseRupeesToPaise(raw) === null) ctx.addIssue({ code: 'custom', path: ['prices', `m${m}`], message: 'Use a price like 12000 or 499.50 (no negatives, at most 2 decimals).' });
    }
  });

export function formToPlanInput(v: PlanFormValues): PlanInput {
  return {
    name: v.name.trim(),
    description: v.description.trim(),
    active: v.active,
    durations: DURATIONS.filter((m) => v.offered[`m${m}`]).map((m) => ({ months: m, pricePaise: parseRupeesToPaise(v.prices[`m${m}`]) ?? 0 })),
    features: v.features,
    maxDoctors: Number(v.maxDoctors),
    maxOtherUsers: Number(v.maxOtherUsers),
    includedMessages: Number(v.includedMessages),
    storageGb: Number(v.storageGb),
    defaultGraceDays: Number(v.defaultGraceDays),
    defaultReadOnlyAfterGrace: v.defaultReadOnlyAfterGrace,
  };
}

export function planToFormValues(plan: Plan): PlanFormValues {
  const has = (m: Duration) => plan.durations.some((d) => d.months === m);
  const price = (m: Duration) => {
    const found = plan.durations.find((d) => d.months === m);
    return found ? paiseToInput(found.pricePaise) : '';
  };
  return {
    name: plan.name,
    description: plan.description,
    active: plan.active,
    offered: { m3: has(3), m6: has(6), m12: has(12) },
    prices: { m3: price(3), m6: price(6), m12: price(12) },
    features: { ...plan.features },
    maxDoctors: String(plan.maxDoctors),
    maxOtherUsers: String(plan.maxOtherUsers),
    includedMessages: String(plan.includedMessages),
    storageGb: String(plan.storageGb),
    defaultGraceDays: String(plan.defaultGraceDays),
    defaultReadOnlyAfterGrace: plan.defaultReadOnlyAfterGrace,
  };
}
