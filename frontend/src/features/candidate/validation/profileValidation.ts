import type { CandidateProfileUpdate } from '../types';

export type ProfileFieldErrors = Partial<Record<keyof CandidateProfileUpdate, string>>;

const placeholderValues = new Set([
  'test', 'testing', 'abcd', 'asdf', 'asdfgh', 'qwerty', 'lorem ipsum',
  'unknown', 'n/a', 'na', 'none', 'null', 'xxx',
]);

const keyboardRuns = ['qwert', 'asdf', 'zxcv', 'poiuy', 'lkjh', 'mnbv', 'hjkl', 'uiop'];
const shortLocationNames = new Set(['la', 'ny', 'dc', 'sf', 'uk', 'ua', 'do', 'ky']);

function hasPlausibleWords(text: string, minimumWords: number) {
  const words = text.match(/[\p{L}\p{M}]+/gu) ?? [];
  if (words.length < minimumWords) return false;
  const letters = words.join('').toLocaleLowerCase();
  if (keyboardRuns.some((run) => letters.includes(run)) || /^(.{2,3})\1+$/u.test(letters)) return false;
  if (words.some((word) => /(.)\1{2,}/iu.test(word))) return false;
  if (/([\p{L}]{2,3})\1[\p{L}]{0,2}$/iu.test(letters)) return false;
  const latinCount = (text.match(/[a-z]/giu) ?? []).length;
  const latinVowels = (text.match(/[aeiouy]/giu) ?? []).length;
  if (latinCount >= 4 && latinVowels === 0) return false;
  if (latinCount >= 6 && latinVowels / latinCount < 0.12) return false;
  return true;
}

function isMeaningfulText(value: string, field: 'title' | 'location' | 'summary') {
  const text = value.trim().replace(/\s+/gu, ' ');
  const letters = text.match(/\p{L}/gu) ?? [];
  if (placeholderValues.has(text.toLocaleLowerCase()) || !letters.length || /^(.)\1{1,}$/u.test(text.replace(/\s/gu, ''))) return false;
  if (field === 'summary') return text.length >= 20 && letters.length / text.length >= 0.42
    && /^[\p{L}\p{M}\p{N}\s.,;:!?()'’“”+\-/#&%]+$/u.test(text)
    && (text.match(/[\p{L}\p{M}]{2,}/gu) ?? []).length >= 3 && hasPlausibleWords(text, 3);
  if (!(letters.length >= 3 || (field === 'location' && shortLocationNames.has(text.toLocaleLowerCase()))) || !hasPlausibleWords(text, 1)) return false;
  if (field === 'title') {
    if (/\d/u.test(text) || !/^[\p{L}\p{M}\s./+#&'-]+$/u.test(text)) return false;
    const punctuation = (text.match(/[./+#&'-]/gu) ?? []).length;
    return punctuation <= Math.max(2, Math.floor(letters.length * 0.35))
      && (letters.length >= 3 || /^(?:ai|qa|ui|ux)$/iu.test(text));
  }
  return /^[\p{L}\p{M}\s,.'’&-]+$/u.test(text)
    && (text.match(/[.'’&-]/gu) ?? []).length <= Math.max(2, Math.floor(letters.length * 0.35));
}

function isValidPhone(value: string) {
  const phone = value.trim();
  if (!phone) return true;
  if (!/^\+?[\d\s().-]+$/u.test(phone)) return false;
  const digits = phone.replace(/\D/gu, '');
  return digits.length >= 7 && digits.length <= 15
    && !/(\d)\1{4,}/u.test(digits)
    && (!phone.startsWith('+') || /^[1-9]/u.test(digits));
}

function isValidUrl(value: string, linkedInOnly = false) {
  if (!value.trim()) return true;
  try {
    const url = new URL(value.trim());
    if (!['http:', 'https:'].includes(url.protocol) || !url.hostname || url.username || url.password) return false;
    if (!linkedInOnly) return true;
    const host = url.hostname.toLowerCase();
    return (host === 'linkedin.com' || host.endsWith('.linkedin.com'))
      && /^\/(in|pub)\/[a-z\d_%~.-]+\/?$/iu.test(url.pathname);
  } catch {
    return false;
  }
}

export function validateProfileForm(form: CandidateProfileUpdate): ProfileFieldErrors {
  const errors: ProfileFieldErrors = {};
  if (!isMeaningfulText(form.currentTitle ?? '', 'title')) errors.currentTitle = 'Enter a readable professional title, such as a role or profession.';
  if (!isMeaningfulText(form.location ?? '', 'location')) errors.location = 'Enter a place name such as a city, region, or country, not numbers or symbols.';
  if (form.phoneNumber && !isValidPhone(form.phoneNumber)) errors.phoneNumber = 'Enter a valid number with 7 to 15 digits and its country code when needed.';
  if (!isMeaningfulText(form.professionalSummary ?? '', 'summary')) errors.professionalSummary = 'Write at least 20 characters in readable sentences; avoid symbol-only, repeated, or random text.';
  if (form.yearsExperience !== null && (!Number.isFinite(form.yearsExperience) || form.yearsExperience < 0 || form.yearsExperience > 60 || Math.round(form.yearsExperience * 10) !== form.yearsExperience * 10)) {
    errors.yearsExperience = 'Enter a value from 0 to 60, using at most one decimal place.';
  }
  if (form.linkedinUrl && !isValidUrl(form.linkedinUrl, true)) errors.linkedinUrl = 'Enter a LinkedIn profile URL, such as https://www.linkedin.com/in/your-name.';
  if (form.portfolioUrl && !isValidUrl(form.portfolioUrl)) errors.portfolioUrl = 'Enter a complete website URL beginning with http:// or https://.';
  return errors;
}
