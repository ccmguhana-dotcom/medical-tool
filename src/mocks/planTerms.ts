/**
 * PROVISIONAL POLICY (isolated here so the backend team can replace it):
 * the documents do not say whether editing a plan changes clinics that already use it.
 * The dev mock therefore PRESERVES existing subscription terms and applies edited terms only to
 * FUTURE assignments (onboarding and "Change plan"). A clinic keeps the snapshot below until
 * one of those happens. Plan name, status and retirement are looked up live.
 * See docs/open-decisions.md (D13).
 */
import type { FeatureFlags, Plan } from '@/features/plans/schemas';

export interface ClinicTerms {
  messages: number;
  storageGb: number;
  maxDoctors: number;
  maxOtherUsers: number;
  features: FeatureFlags;
}

export const snapshotTerms = (plan: Plan): ClinicTerms => ({
  messages: plan.includedMessages,
  storageGb: plan.storageGb,
  maxDoctors: plan.maxDoctors,
  maxOtherUsers: plan.maxOtherUsers,
  features: { ...plan.features },
});
