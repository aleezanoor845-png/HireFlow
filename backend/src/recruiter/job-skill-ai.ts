import { BadGatewayException } from '@nestjs/common';
import { normalizeSkillName } from './cv-skill-extraction';

export const JOB_SKILL_RESPONSE_SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    requiredSkills: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { name: { type: 'string' }, evidence: { type: 'string' }, weight: { type: 'integer', enum: [1, 2, 3] } }, required: ['name', 'evidence', 'weight'] } },
    optionalSkills: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { name: { type: 'string' }, evidence: { type: 'string' }, weight: { type: 'integer', enum: [1, 2, 3] } }, required: ['name', 'evidence', 'weight'] } },
    responsibilities: { type: 'array', items: { type: 'string' } },
  }, required: ['requiredSkills', 'optionalSkills', 'responsibilities'],
} as const;

function normalizeEvidence(value: string) { return value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim().replace(/\s+/g, ' '); }

export function validateJobSkillSuggestions(raw: unknown, description: string) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BadGatewayException('Job description analysis returned an invalid result. Please retry.');
  const value = raw as Record<string, unknown>;
  if (!Array.isArray(value.requiredSkills) || !Array.isArray(value.optionalSkills) || !Array.isArray(value.responsibilities) || value.requiredSkills.length + value.optionalSkills.length > 40) throw new BadGatewayException('Job description analysis returned an incomplete result. Please retry.');
  const source = normalizeEvidence(description);
  const names = new Set<string>();
  const normalize = (items: unknown[]) => items.flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    if (typeof row.name !== 'string' || row.name.trim().length < 2 || row.name.trim().length > 120 || typeof row.evidence !== 'string' || row.evidence.trim().length < 4 || row.evidence.length > 240 || ![1, 2, 3].includes(row.weight as number)) return [];
    const name = row.name.trim().replace(/\s+/g, ' ');
    const key = normalizeSkillName(name);
    const evidence = normalizeEvidence(row.evidence);
    if (!key || !evidence || !source.includes(evidence) || names.has(key)) return [];
    names.add(key);
    return [{ name, canonicalName: key, evidence: row.evidence.trim(), weight: row.weight as 1 | 2 | 3 }];
  });
  return { requiredSkills: normalize(value.requiredSkills), optionalSkills: normalize(value.optionalSkills), responsibilities: value.responsibilities.filter((item): item is string => typeof item === 'string' && item.trim().length >= 3 && item.length <= 240).slice(0, 20) };
}

export function parseStructuredOutput(output: string | undefined) {
  if (!output || output.length > 20_000) throw new BadGatewayException('The AI provider returned no usable suggestions. Please retry.');
  try { return JSON.parse(output) as unknown; } catch { throw new BadGatewayException('The AI provider returned an unreadable result. Please retry.'); }
}
