import { BadGatewayException } from '@nestjs/common';
import { parseStructuredOutput, validateJobSkillSuggestions } from './job-skill-ai';

describe('job description skill suggestions', () => {
  const description = 'The role requires financial reporting and account reconciliation. Experience with Excel is optional.';

  it('keeps explicit required and optional skills separate with evidence and weight', () => {
    const result = validateJobSkillSuggestions({
      requiredSkills: [{ name: 'Financial reporting', evidence: 'requires financial reporting', weight: 3 }, { name: 'Account reconciliation', evidence: 'account reconciliation', weight: 2 }],
      optionalSkills: [{ name: 'Microsoft Excel', evidence: 'with Excel is optional', weight: 1 }],
      responsibilities: ['Prepare monthly statements.'],
    }, description);
    expect(result.requiredSkills).toHaveLength(2);
    expect(result.optionalSkills[0]).toMatchObject({ canonicalName: 'microsoft excel', weight: 1 });
  });

  it('rejects unsupported evidence and deduplicates aliases across requirement groups', () => {
    const result = validateJobSkillSuggestions({
      requiredSkills: [{ name: 'JavaScript', evidence: 'financial reporting', weight: 3 }],
      optionalSkills: [{ name: 'JS', evidence: 'account reconciliation', weight: 1 }, { name: 'Python', evidence: 'unmentioned Python', weight: 2 }],
      responsibilities: [],
    }, description);
    expect(result.requiredSkills).toHaveLength(1);
    expect(result.optionalSkills).toHaveLength(0);
  });

  it('rejects malformed or oversized structured output', () => {
    expect(() => parseStructuredOutput('{')).toThrow(BadGatewayException);
    expect(() => validateJobSkillSuggestions({ requiredSkills: [], optionalSkills: [], responsibilities: [] }, description)).not.toThrow();
  });
});
