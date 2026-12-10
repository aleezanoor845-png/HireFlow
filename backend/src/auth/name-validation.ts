export const personNamePattern = /^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u;

export function normalizePersonName(value: string) {
  const name = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  if (name !== name.toLocaleLowerCase() && name !== name.toLocaleUpperCase()) return name;
  return name.toLocaleLowerCase().replace(/(^|[\s.'\u2019-])(\p{L})/gu, (_match, separator: string, letter: string) => `${separator}${letter.toLocaleUpperCase()}`);
}

export function isValidPersonName(value: string) {
  const name = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  const letterCount = Array.from(name.matchAll(/\p{L}/gu)).length;
  return letterCount >= 3 && personNamePattern.test(name);
}
