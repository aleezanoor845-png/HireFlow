import { isMeaningfulProfileText, isValidCandidatePhone, isValidProfileUrl, normalizeOptionalText, normalizeRequiredText } from './candidate-profile-validation';

describe('candidate profile validation helpers', () => {
  it.each(['Software Engineer', 'UI/UX Designer', 'Student', 'Développeuse front-end'])('accepts a professional title: %s', (title) => {
    expect(isMeaningfulProfileText(title, 'title')).toBe(true);
  });

  it.each(['1234', '!!!', 'ABCD', '   '])('rejects a meaningless title: %s', (title) => {
    expect(isMeaningfulProfileText(title, 'title')).toBe(false);
  });

  it('accepts international locations and rejects number-only values', () => {
    expect(isMeaningfulProfileText('Montréal, Canada', 'location')).toBe(true);
    expect(isMeaningfulProfileText('123456', 'location')).toBe(false);
  });

  it('requires a useful summary without limiting its wording', () => {
    expect(isMeaningfulProfileText('I build accessible products with design and engineering teams.', 'summary')).toBe(true);
    expect(isMeaningfulProfileText('I love design.', 'summary')).toBe(false);
    expect(isMeaningfulProfileText('######## 12345', 'summary')).toBe(false);
  });

  it('rejects short consonant strings and punctuation-heavy keyboard mash from the profile screenshot', () => {
    expect(isMeaningfulProfileText('mm', 'title')).toBe(false);
    expect(isMeaningfulProfileText('ls', 'location')).toBe(false);
    expect(isMeaningfulProfileText('Is', 'location')).toBe(false);
    expect(isMeaningfulProfileText('m(((((((*&&&&&&&222222222222KKKKKKKKKKKKK', 'summary')).toBe(false);
    expect(isMeaningfulProfileText('qwerty keyboard mash', 'summary')).toBe(false);
  });

  it.each(['asdfgh', 'xxxxxxx', 'Frontend 123', 'Developer @@@', '%%%%%%'])('rejects random or malformed professional titles: %s', (title) => {
    expect(isMeaningfulProfileText(title, 'title')).toBe(false);
  });

  it.each(['123456', '@@@@@@', 'qwerty as a professional', 'mmmmmmmmmmmmmmmmmmmm', 'I build apps !!!!!! &&&&&&&&&&'])('rejects meaningless summaries: %s', (summary) => {
    expect(isMeaningfulProfileText(summary, 'summary')).toBe(false);
  });

  it('allows varied professional titles, international locations, and readable summaries', () => {
    expect(isMeaningfulProfileText('QA Engineer', 'title')).toBe(true);
    expect(isMeaningfulProfileText('C++ Developer', 'title')).toBe(true);
    expect(isMeaningfulProfileText('LA', 'location')).toBe(true);
    expect(isMeaningfulProfileText('Montréal, Canada', 'location')).toBe(true);
    expect(isMeaningfulProfileText('Computer science student with experience in React, JavaScript and database development.', 'summary')).toBe(true);
    expect(isMeaningfulProfileText('Software engineer with 5 years of experience building REST APIs.', 'summary')).toBe(true);
    expect(isMeaningfulProfileText('New York, USA', 'location')).toBe(true);
  });

  it('accepts formatted international numbers and rejects malformed or repeated digits', () => {
    expect(isValidCandidatePhone('+92 300 123 4567')).toBe(true);
    expect(isValidCandidatePhone('+44 (20) 7123-4567')).toBe(true);
    expect(isValidCandidatePhone('1234')).toBe(false);
    expect(isValidCandidatePhone('letters only')).toBe(false);
    expect(isValidCandidatePhone('+92 111111111')).toBe(false);
  });

  it('validates LinkedIn profile URLs and safe portfolio protocols', () => {
    expect(isValidProfileUrl('https://www.linkedin.com/in/alex-rivera', true)).toBe(true);
    expect(isValidProfileUrl('https://linkedin.com/jobs/view/1', true)).toBe(false);
    expect(isValidProfileUrl('javascript:alert(1)')).toBe(false);
    expect(isValidProfileUrl('https://portfolio.example')).toBe(true);
  });

  it('trims required text and converts empty optional text to null', () => {
    expect(normalizeRequiredText('  Product designer  ')).toBe('Product designer');
    expect(normalizeOptionalText('   ')).toBeNull();
  });
});
