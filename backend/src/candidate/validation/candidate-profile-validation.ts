const placeholderValues = new Set([
  'test', 'testing', 'abcd', 'asdf', 'asdfgh', 'qwerty', 'lorem ipsum',
  'unknown', 'n/a', 'na', 'none', 'null', 'xxx',
]);

const keyboardRuns = ['qwert', 'asdf', 'zxcv', 'poiuy', 'lkjh', 'mnbv', 'hjkl', 'uiop'];
const shortLocationNames = new Set(['la', 'ny', 'dc', 'sf', 'uk', 'ua', 'do', 'ky']);

function hasKeyboardMash(text: string) {
  const lettersOnly = text.toLocaleLowerCase().replace(/[^\p{L}]/gu, '');
  return keyboardRuns.some((run) => lettersOnly.includes(run));
}

function hasPlausibleWords(text: string, minimumWords: number) {
  const words = text.match(/[\p{L}\p{M}]+/gu) ?? [];
  if (words.length < minimumWords || hasKeyboardMash(text)) return false;
  const lettersOnly = words.join('').toLocaleLowerCase();
  if (/^(.{2,3})\1+$/u.test(lettersOnly)) return false;
  if (words.some((word) => /(.)\1{2,}/iu.test(word))) return false;
  if (/([\p{L}]{2,3})\1[\p{L}]{0,2}$/iu.test(lettersOnly)) return false;

  // Catch obvious keyboard mashes while avoiding a dictionary or profession allowlist:
  // Unicode words and common abbreviations remain valid; Latin words with no vowel
  // are suspicious unless they are very short abbreviations (e.g. "QA").
  const latinLetters = (text.match(/[a-z]/giu) ?? []).length;
  const latinVowels = (text.match(/[aeiouy]/giu) ?? []).length;
  if (latinLetters >= 4 && latinVowels === 0) return false;
  if (latinLetters >= 6 && latinVowels / latinLetters < 0.12) return false;
  return true;
}

export function normalizeOptionalText(value: unknown): unknown {
  if (typeof value !== 'string') return value;
  return value.trim() || null;
}

export function normalizeRequiredText(value: unknown): unknown {
  return typeof value === 'string' ? value.trim() : value;
}

export function isMeaningfulProfileText(value: unknown, field: 'title' | 'location' | 'summary'): boolean {
  if (typeof value !== 'string') return false;
  const text = value.trim().replace(/\s+/gu, ' ');
  const normalized = text.toLocaleLowerCase();
  const letters = text.match(/\p{L}/gu) ?? [];

  if (placeholderValues.has(normalized) || !letters.length || /^(.)\1{1,}$/u.test(text.replace(/\s/gu, ''))) return false;
  if (field === 'summary') {
    if (text.length < 20 || (letters.length / text.length) < 0.42) return false;
    if (!hasPlausibleWords(text, 3)) return false;
    if (!/^[\p{L}\p{M}\p{N}\s.,;:!?()'’“”+\-/#&%]+$/u.test(text)) return false;
    if ((text.match(/[\p{L}\p{M}]{2,}/gu) ?? []).length < 3) return false;
  } else {
    if (letters.length < 3 && (field !== 'location' || !shortLocationNames.has(normalized))) return false;
    if (!hasPlausibleWords(text, 1)) return false;
    if (field === 'title') {
      // Titles are words rather than arbitrary free text. Keep legitimate technical
      // punctuation (UI/UX, C++, .NET) while rejecting digits and symbol-heavy input.
      if (/\d/u.test(text) || !/^[\p{L}\p{M}\s./+#&'-]+$/u.test(text)) return false;
      const punctuation = (text.match(/[./+#&'-]/gu) ?? []).length;
      if (punctuation > Math.max(2, Math.floor(letters.length * 0.35))) return false;
      if (letters.length < 3 && !/^(?:ai|qa|ui|ux)$/iu.test(text)) return false;
    } else {
      if (!/^[\p{L}\p{M}\s,.'’&-]+$/u.test(text)) return false;
      if ((text.match(/[.'’&-]/gu) ?? []).length > Math.max(2, Math.floor(letters.length * 0.35))) return false;
    }
  }
  return true;
}

export function isValidCandidatePhone(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const phone = value.trim();
  if (!phone || !/^\+?[\d\s().-]+$/u.test(phone)) return false;

  const digits = phone.replace(/\D/gu, '');
  if (digits.length < 7 || digits.length > 15 || /(\d)\1{4,}/u.test(digits)) return false;
  return !phone.startsWith('+') || /^[1-9]/u.test(digits);
}

export function isValidProfileUrl(value: unknown, linkedInOnly = false): boolean {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) return false;
    if (!linkedInOnly) return true;
    const host = url.hostname.toLowerCase();
    return (host === 'linkedin.com' || host.endsWith('.linkedin.com'))
      && /^\/(in|pub)\/[a-z\d_%~.-]+\/?$/iu.test(url.pathname);
  } catch {
    return false;
  }
}
