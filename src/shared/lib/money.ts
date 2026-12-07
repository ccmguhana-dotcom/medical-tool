/**
 * Money is carried as INTEGER PAISE (1 rupee = 100 paise) everywhere: API, state and storage.
 * Floating point is never used for amounts. Currency is INR only.
 */
const RUPEES = /^\d{1,9}(\.\d{1,2})?$/;

/** "12000", "12,000" or "499.50" → paise. Returns null for empty, negative, non-numeric or >2 decimals. */
export function parseRupeesToPaise(input: string): number | null {
  const text = input.trim().replace(/,/g, '');
  if (!RUPEES.test(text)) return null;
  const [whole = '0', frac = ''] = text.split('.');
  return Number(whole) * 100 + Number(frac.padEnd(2, '0'));
}

const grouping = new Intl.NumberFormat('en-IN');

/** 1200000 → "₹12,000"; 49950 → "₹499.50" */
export function formatRupees(paise: number): string {
  const rupees = Math.trunc(paise / 100);
  const rest = paise % 100;
  return `₹${grouping.format(rupees)}${rest ? `.${String(rest).padStart(2, '0')}` : ''}`;
}

/** Value for an <input>: 1200000 → "12000", 49950 → "499.50". */
export function paiseToInput(paise: number): string {
  const rest = paise % 100;
  return `${Math.trunc(paise / 100)}${rest ? `.${String(rest).padStart(2, '0')}` : ''}`;
}
