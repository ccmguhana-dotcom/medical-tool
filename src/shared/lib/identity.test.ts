import { compactKey, nameMatch, normalizePhone, wordKey } from './identity';

describe('identity normalisation', () => {
  it('ignores case, spacing and punctuation in names', () => {
    expect(compactKey('  K.M.C.H.  Clinic ')).toBe(compactKey('kmch clinic'));
    expect(compactKey('Mother & Child')).toBe(compactKey('mother and child'));
    expect(compactKey('முருகன்')).toBe('முருகன்'); // vowel signs are kept
  });

  it('keeps word boundaries in addresses', () => {
    expect(wordKey('12, Main-Road.')).toBe('12 main road');
    expect(wordKey('1/23 Main Road')).not.toBe(wordKey('12/3 Main Road'));
  });

  it('normalises Indian and international phone numbers', () => {
    for (const raw of ['9876543210', '09876543210', '+91 98765 43210', '0091-9876543210', '91 9876543210']) expect(normalizePhone(raw)).toBe('+919876543210');
    expect(normalizePhone('0424 2000001')).toBe('+914242000001');
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
    expect(normalizePhone('200001')).toBeNull();
  });

  it('finds exact, partial and reordered names', () => {
    expect(nameMatch('kmch', 'K.M.C.H')).toBe('name');
    expect(nameMatch('KMCH', 'KMCH City Clinic')).toBe('similarName');
    expect(nameMatch('clinic kumar', 'Kumar Clinic')).toBe('similarName');
    expect(nameMatch('KMCH', 'Kumar Clinic')).toBeNull();
    expect(nameMatch('k', 'Kumar Clinic')).toBeNull();
    expect(nameMatch('a', 'A')).toBe('name');
    expect(nameMatch('***', '***')).toBe('name');
    expect(nameMatch('', '')).toBeNull();
  });
});
