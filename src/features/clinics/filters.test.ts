import { DEFAULT_FILTERS, filtersFromSearch, filtersToSearch, hasActiveFilters } from './filters';

describe('clinic filters <-> URL', () => {
  it('reads defaults from an empty URL', () => {
    expect(filtersFromSearch(new URLSearchParams(''))).toEqual({ show: 'all', plan: 'all' });
  });
  it('reads valid params', () => {
    expect(filtersFromSearch(new URLSearchParams('q=erode&show=grace&plan=pro'))).toEqual({ show: 'grace', plan: 'pro' }); // search text is never read from the URL
  });
  it('ignores an unknown "show" value', () => {
    expect(filtersFromSearch(new URLSearchParams('show=hacked')).show).toBe('all');
  });
  it('writes only non-default values and keeps unrelated params', () => {
    expect(filtersToSearch(DEFAULT_FILTERS, new URLSearchParams('keep=1&q=old')).toString()).toBe('keep=1');
    expect(filtersToSearch({ show: 'exp15', plan: 'all' }).toString()).toBe('show=exp15');
  });
  it('detects active filters', () => {
    expect(hasActiveFilters(DEFAULT_FILTERS)).toBe(false);
    expect(hasActiveFilters({ ...DEFAULT_FILTERS, q: 'x' })).toBe(true);
    expect(hasActiveFilters({ ...DEFAULT_FILTERS, plan: 'pro' })).toBe(true);
  });
});
