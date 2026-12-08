import type { ClinicDetail } from './schemas';

/** Why the Inventory & Medicine Billing module is on or off for this clinic. */
export function inventoryText(c: Pick<ClinicDetail, 'inventoryEnabled' | 'hasPharmacy' | 'effectiveFeatures'>): string {
  if (c.inventoryEnabled) return 'Enabled';
  if (!c.hasPharmacy) return 'Disabled (no in-house pharmacy)';
  if (!c.effectiveFeatures.inventory) return 'Disabled (not included in the plan)';
  return 'Disabled (the Clinic Admin can turn it on)';
}
