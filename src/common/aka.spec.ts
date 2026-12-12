import { normalizeAka, parseAka } from './aka.js';

describe('AKA', () => {
  it('trata Yisús y yisus como la misma persona', () => {
    expect(normalizeAka('Yisús')).toBe(normalizeAka('  yisus '));
  });

  it('rechaza un AKA demasiado corto', () => {
    expect(parseAka('a')).toBeNull();
  });
});
