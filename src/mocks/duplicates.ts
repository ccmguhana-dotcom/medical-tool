/** DEVELOPMENT MOCK of the server's duplicate detection. The real backend implements the same contract. */
import type { AdminConflict, DuplicateMatch } from '@/features/clinics/schemas';
import type { DuplicateCheckInput } from '@/features/clinics/actionSchemas';
import { compactKey, nameMatch, phoneKey, wordKey } from '@/shared/lib/identity';
import { getMockToday } from './clock';
import { getDb } from './db';
import { computeStatus, daysToExpiry } from './status';

export function findDuplicates(input: DuplicateCheckInput): DuplicateMatch[] {
  const today = getMockToday();
  const phone = phoneKey(input.phone);
  return getDb()
    .clinics.flatMap((c): DuplicateMatch[] => {
      const byName = nameMatch(input.name, c.name);
      const samePhone = phone.length >= 6 && phoneKey(c.phone) === phone;
      if (!byName && !samePhone) return [];
      // Confirmed duplicate: same normalised name, phone AND physical address (street and city).
      const confirmed = byName === 'name' && samePhone && wordKey(c.address) === wordKey(input.address) && compactKey(c.city) === compactKey(input.city);
      return [{
        id: c.id, clinicCode: c.clinicCode, name: c.name, city: c.city, address: c.address, phone: c.phone,
        status: computeStatus(c, today), daysToExpiry: daysToExpiry(c.expiry, today),
        nameMatch: byName, samePhone, confirmed,
      }];
    })
    .sort((a, b) => Number(b.confirmed) - Number(a.confirmed) || Number(b.nameMatch === 'name') - Number(a.nameMatch === 'name') || a.name.localeCompare(b.name));
}

/** The mock only knows the initial admin accounts; a real backend must check every user account. */
export function findAdminConflicts(input: { email: string; mobile: string }): AdminConflict[] {
  const email = input.email.trim().toLowerCase();
  const mobile = input.mobile.trim() ? phoneKey(input.mobile) : '';
  return getDb().clinics.flatMap((c) => {
    const account = { clinicId: c.id, clinicCode: c.clinicCode, clinicName: c.name, role: c.admin.role };
    return [
      ...(email && c.admin.email.toLowerCase() === email ? [{ field: 'email' as const, ...account }] : []),
      ...(mobile && phoneKey(c.admin.phone) === mobile ? [{ field: 'mobile' as const, ...account }] : []),
    ];
  });
}
