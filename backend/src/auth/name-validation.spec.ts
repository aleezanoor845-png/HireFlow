import { isValidPersonName, normalizePersonName } from './name-validation';

describe('Candidate name validation', () => {
  it.each(['Eliza Noor', 'Élodie García-Müller', "D'Arcy O'Connor", 'J. R. R. Tolkien', '李小龍'])('accepts a legitimate name: %s', (name) => {
    expect(isValidPersonName(name)).toBe(true);
  });

  it.each(['', '  ', 'no', 'a b', '12345', '!!!', 'A--B', 'A  B'])('rejects an incomplete or malformed name: %s', (name) => {
    expect(isValidPersonName(name)).toBe(false);
  });

  it('normalizes spacing and all-lowercase or all-uppercase entries without changing mixed-case spelling', () => {
    expect(normalizePersonName('  eliza   noor ')).toBe('Eliza Noor');
    expect(normalizePersonName('ELIZA NOOR')).toBe('Eliza Noor');
    expect(normalizePersonName('mary-jane')).toBe('Mary-Jane');
    expect(normalizePersonName("o'neil")).toBe("O'Neil");
    expect(normalizePersonName('ÉLODIE GARCÍA')).toBe('Élodie García');
    expect(normalizePersonName('McDonald')).toBe('McDonald');
  });
});
