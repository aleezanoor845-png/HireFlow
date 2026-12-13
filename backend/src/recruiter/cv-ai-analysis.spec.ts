import { BadGatewayException } from '@nestjs/common';
import { calculateCvEvidenceMatch, cvTextForProvider, validateCvAiResult } from './cv-ai-analysis';
import { skillNameSupportedByEvidence } from './cv-skill-extraction';

describe('CV AI result validation and CV-only matching', () => {
  const source = 'Built React.js interfaces and used JavaScript for product delivery. Led finance reporting.';
  const catalog = [{ id: 'react-id', name: 'React', normalizedName: 'react' }, { id: 'js-id', name: 'JavaScript', normalizedName: 'javascript' }];

  it('normalizes aliases, verifies evidence, and excludes unsupported claims', () => {
    const result = validateCvAiResult({
      skills: [
        { name: 'React.js', evidence: 'Built React.js interfaces', confidence: 0.96, classification: 'EXPLICIT' },
        { name: 'Python', evidence: 'Python was used extensively', confidence: 0.9, classification: 'EXPLICIT' },
        { name: 'Java', evidence: 'used JavaScript for product delivery', confidence: 0.94, classification: 'EXPLICIT' },
      ], experienceSummary: { text: 'Built product interfaces.', evidence: 'Built React.js interfaces' }, responsibilities: [{ text: 'Delivered product features.', evidence: 'for product delivery' }],
    }, source, catalog);
    expect(result.skills).toHaveLength(1);
    expect(result.skills[0]).toMatchObject({ canonicalName: 'React', catalogId: 'react-id', classification: 'EXPLICIT' });
  });

  it('deduplicates aliases and validates type, confidence, excerpt and size limits', () => {
    const result = validateCvAiResult({ skills: [
      { name: 'JavaScript', evidence: 'used JavaScript for product delivery', confidence: 0.8, classification: 'EXPLICIT' },
      { name: 'JS', evidence: 'JavaScript for product delivery', confidence: 0.9, classification: 'EXPLICIT' },
      { name: 'React', evidence: 'React was used', confidence: 2, classification: 'EXPLICIT' },
    ], experienceSummary: { text: '', evidence: '' }, responsibilities: [] }, source, catalog);
    expect(result.skills).toHaveLength(1);
    expect(result.skills[0].canonicalName).toBe('JavaScript');
    expect(() => validateCvAiResult({ skills: [], experienceSummary: { text: 'x'.repeat(1201), evidence: source }, responsibilities: [] }, source, catalog)).toThrow(BadGatewayException);
  });

  it('scores only explicit CV evidence against weighted requirements, independent of profile skills', () => {
    const extracted = validateCvAiResult({ skills: [
      { name: 'React', evidence: 'Built React.js interfaces', confidence: 0.95, classification: 'EXPLICIT' },
      { name: 'Python', evidence: 'Python was used', confidence: 0.9, classification: 'INFERRED' },
    ], experienceSummary: { text: '', evidence: '' }, responsibilities: [] }, source, catalog).skills;
    const result = calculateCvEvidenceMatch(extracted, [
      { id: 'react-id', name: 'React', weight: 3 },
      { id: 'python-id', name: 'Python', weight: 1 },
    ]);
    expect(result.match).toMatchObject({ method: 'weighted-cosine', score: 95, matchedSkills: ['React'], missingSkills: ['Python'] });
    expect(result.matchingSkills.map((item) => item.name)).toEqual(['React']);
  });

  it('redacts common direct contact values and caps provider input', () => {
    const safe = cvTextForProvider('Email me at person@example.com or call +1 (555) 123-4567 https://example.com');
    expect(safe).not.toContain('person@example.com');
    expect(safe).not.toContain('https://example.com');
    expect(cvTextForProvider('x'.repeat(25_000))).toHaveLength(20_000);
  });

  it('does not treat JavaScript as Java or match short aliases inside unrelated words', () => {
    expect(skillNameSupportedByEvidence('Java', 'JavaScript')).toBe(false);
    expect(skillNameSupportedByEvidence('JavaScript', 'JS')).toBe(true);
    expect(skillNameSupportedByEvidence('JavaScript', 'adjust')).toBe(false);
  });

  it('canonicalizes and deduplicates aliased job requirements before applying weights', () => {
    const extracted = validateCvAiResult({ skills: [{ name: 'React.js', evidence: 'Built React.js interfaces', confidence: 0.9, classification: 'EXPLICIT' }], experienceSummary: { text: '', evidence: '' }, responsibilities: [] }, source, catalog).skills;
    const result = calculateCvEvidenceMatch(extracted, [
      { id: 'react-id', name: 'React', weight: 1 },
      { id: 'react-alias-id', name: 'React.js', weight: 3 },
    ]);
    expect(result.match).toMatchObject({ score: 100, requiredSkillCount: 1, matchedSkills: ['React.js'] });
  });
});
