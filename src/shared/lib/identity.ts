/**
 * Normalisation used to compare clinic and account identities. The development mock applies these rules;
 * the real backend must apply its own and store the normalised values (see docs/multi-tenant-architecture.md).
 */
const clean = (value: string) => value.normalize('NFKC').toLowerCase().replace(/&/g, ' and ');
/** Anything that is not a letter, combining mark (Tamil vowel signs) or digit. */
const SEPARATORS = /[^\p{L}\p{M}\p{N}]+/gu;

/** For names and cities: ignores case, spacing and punctuation ("K.M.C.H" = "kmch"). */
export const compactKey = (value: string): string => clean(value).replace(SEPARATORS, '');
/** For addresses: keeps word boundaries, so door number "1/23" is not the same as "12/3". */
export const wordKey = (value: string): string => clean(value).replace(SEPARATORS, ' ').trim();

export function nameMatch(typed: string, existing: string): 'name' | 'similarName' | null {
  // A name with no letters or digits is still compared as written.
  const a = compactKey(typed) || typed.trim();
  const b = compactKey(existing) || existing.trim();
  if (a && a === b) return 'name'; // exact match counts at any length
  if (a.length < 2) return null;
  if (b.includes(a) || (b.length >= 4 && a.includes(b))) return 'similarName';
  const words = wordKey(existing).split(' ');
  return wordKey(typed).split(' ').every((t) => words.some((w) => w.startsWith(t))) ? 'similarName' : null;
}

/**
 * E.164 form, or null when the number is incomplete. Numbers without a country code are read as Indian
 * (mobile or STD code + landline). Other countries need a leading "+" or "00".
 */
export function normalizePhone(raw: string): string | null {
  const text = raw.trim();
  let digits = text.replace(/\D/g, '');
  const international = text.startsWith('+') || digits.startsWith('00');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (international) {
    if (digits.startsWith('91')) {
      const national = digits.slice(2).replace(/^0/, '');
      return national.length === 10 ? `+91${national}` : null;
    }
    return digits.length >= 8 && digits.length <= 15 ? `+${digits}` : null;
  }
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
  return digits.length === 10 ? `+91${digits}` : null;
}

/** Comparison key: E.164 when possible, otherwise just the digits (e.g. a landline without STD code). */
export const phoneKey = (raw: string): string => normalizePhone(raw) ?? raw.replace(/\D/g, '');
