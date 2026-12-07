import { formatRupees, paiseToInput, parseRupeesToPaise } from './money';

describe('money (integer paise)', () => {
  it('parses rupee text exactly, without floating point', () => {
    expect(parseRupeesToPaise('12000')).toBe(1_200_000);
    expect(parseRupeesToPaise('12,000')).toBe(1_200_000);
    expect(parseRupeesToPaise('499.5')).toBe(49_950);
    expect(parseRupeesToPaise('0.07')).toBe(7);
    expect(parseRupeesToPaise('0')).toBe(0); // zero is a real price
    expect(parseRupeesToPaise('1.1')).toBe(110);
  });
  it('rejects empty, negative, too precise and non-numeric input', () => {
    for (const bad of ['', ' ', '-5', '1.234', 'abc', '1e3', '1.', '.5', '12 000']) expect(parseRupeesToPaise(bad)).toBeNull();
  });
  it('formats with Indian grouping and shows paise only when present', () => {
    expect(formatRupees(1_200_000)).toBe('₹12,000');
    expect(formatRupees(49_950)).toBe('₹499.50');
    expect(formatRupees(0)).toBe('₹0');
    expect(formatRupees(12_345_678_00)).toBe('₹1,23,45,678');
  });
  it('round-trips through input text', () => {
    for (const paise of [0, 7, 100, 49_950, 1_200_000]) expect(parseRupeesToPaise(paiseToInput(paise))).toBe(paise);
  });
});
