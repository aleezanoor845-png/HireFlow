import { BadGatewayException, ServiceUnavailableException } from '@nestjs/common';
import { normalizeSkillName, skillNameSupportedByEvidence } from './cv-skill-extraction';
import { cosineSkillSimilarity } from './skill-similarity';
import type { SkillVectorEntry } from './skill-similarity';

export const MAX_AI_CV_TEXT_CHARS = 20_000;

export interface AiCvSkill { name: string; evidence: string; confidence: number; classification: 'EXPLICIT' | 'INFERRED' }
export interface ValidatedCvSkill extends AiCvSkill { canonicalName: string; catalogId: string | null }

export const CV_SKILL_RESPONSE_SCHEMA = {
  type: 'object', additionalProperties: false,
  properties: {
    skills: { type: 'array', items: { type: 'object', additionalProperties: false, properties: {
      name: { type: 'string' }, evidence: { type: 'string' }, confidence: { type: 'number' }, classification: { type: 'string', enum: ['EXPLICIT', 'INFERRED'] },
    }, required: ['name', 'evidence', 'confidence', 'classification'] } },
    experienceSummary: { type: 'object', additionalProperties: false, properties: { text: { type: 'string' }, evidence: { type: 'string' } }, required: ['text', 'evidence'] },
    responsibilities: { type: 'array', items: { type: 'object', additionalProperties: false, properties: { text: { type: 'string' }, evidence: { type: 'string' } }, required: ['text', 'evidence'] } },
  }, required: ['skills', 'experienceSummary', 'responsibilities'],
} as const;

export function cvTextForProvider(text: string) {
  return text.slice(0, MAX_AI_CV_TEXT_CHARS)
    .replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, '[email removed]')
    .replace(/(?:\+?\d[\d().\s-]{7,}\d)/g, '[phone removed]')
    .replace(/https?:\/\/\S+/gi, '[url removed]');
}

function normalizedEvidence(value: string) {
  return value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim().replace(/\s+/g, ' ');
}

export function validateCvAiResult(raw: unknown, sourceText: string, catalog: Array<{ id: string; name: string; normalizedName?: string }>) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BadGatewayException('CV analysis returned an invalid result. Please retry.');
  const value = raw as Record<string, unknown>;
  if (!Array.isArray(value.skills) || !value.experienceSummary || typeof value.experienceSummary !== 'object' || !Array.isArray(value.responsibilities)) throw new BadGatewayException('CV analysis returned an incomplete result. Please retry.');
  if (value.skills.length > 50 || value.responsibilities.length > 20) throw new BadGatewayException('CV analysis returned an oversized result. Please retry.');
  const summary = value.experienceSummary as Record<string, unknown>;
  if (typeof summary.text !== 'string' || typeof summary.evidence !== 'string') throw new BadGatewayException('CV analysis returned an invalid experience summary. Please retry.');
  if (summary.text.length > 1200 || summary.evidence.length > 320) throw new BadGatewayException('CV analysis returned an oversized experience summary. Please retry.');
  const byName = new Map<string, { id: string; name: string }>();
  for (const entry of catalog) byName.set(normalizeSkillName(entry.normalizedName || entry.name), { id: entry.id, name: entry.name });
  const evidenceText = normalizedEvidence(sourceText);
  const deduplicated = new Map<string, ValidatedCvSkill>();
  for (const item of value.skills) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const skill = item as Record<string, unknown>;
    if (typeof skill.name !== 'string' || skill.name.trim().length < 2 || skill.name.trim().length > 80 || typeof skill.evidence !== 'string' || skill.evidence.trim().length < 3 || skill.evidence.length > 320 || typeof skill.confidence !== 'number' || !Number.isFinite(skill.confidence) || skill.confidence < 0 || skill.confidence > 1 || !['EXPLICIT', 'INFERRED'].includes(String(skill.classification))) continue;
    const evidence = normalizedEvidence(skill.evidence);
    const normalizedName = normalizeSkillName(skill.name);
    if (!normalizedName || !evidence || !evidenceText.includes(evidence)) continue;
    if (skill.classification === 'EXPLICIT' && !skillNameSupportedByEvidence(skill.name, skill.evidence)) continue;
    const canonical = byName.get(normalizedName);
    const result: ValidatedCvSkill = { name: skill.name.trim(), evidence: skill.evidence.trim(), confidence: skill.confidence, classification: skill.classification as AiCvSkill['classification'], canonicalName: canonical?.name ?? normalizedName, catalogId: canonical?.id ?? null };
    const key = canonical ? `catalog:${canonical.id}` : `custom:${normalizedName}`;
    const previous = deduplicated.get(key);
    if (!previous || (result.classification === 'EXPLICIT' && previous.classification !== 'EXPLICIT') || (result.classification === previous.classification && result.confidence > previous.confidence)) deduplicated.set(key, result);
  }
  const summaryText = summary.text.trim();
  const summaryEvidence = normalizedEvidence(summary.evidence);
  const experienceSummary = summaryText && summaryEvidence && evidenceText.includes(summaryEvidence) ? summaryText : '';
  const responsibilities = value.responsibilities.flatMap((item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return [];
    const row = item as Record<string, unknown>;
    if (typeof row.text !== 'string' || row.text.trim().length < 3 || row.text.length > 240 || typeof row.evidence !== 'string' || row.evidence.length < 3 || row.evidence.length > 320) return [];
    return evidenceText.includes(normalizedEvidence(row.evidence)) ? [{ text: row.text.trim(), evidence: row.evidence.trim() }] : [];
  }).slice(0, 20);
  return { skills: [...deduplicated.values()], experienceSummary, experienceSummaryEvidence: experienceSummary ? summary.evidence.trim() : '', responsibilities };
}

export function parseCvAiResult(output: string | undefined) {
  if (!output || output.length > 20_000) throw new ServiceUnavailableException('CV analysis did not return a usable result. Please retry.');
  try { return JSON.parse(output) as unknown; }
  catch { throw new ServiceUnavailableException('CV analysis returned an unreadable result. Please retry.'); }
}

export function calculateCvEvidenceMatch(skills: ValidatedCvSkill[], required: SkillVectorEntry[]) {
  const requiredByCanonical = new Map<string, SkillVectorEntry>();
  for (const item of required) {
    const key = normalizeSkillName(item.name);
    const previous = requiredByCanonical.get(key);
    const weight = Math.max(1, Math.min(3, Number.isFinite(item.weight) ? Math.trunc(item.weight!) : 1));
    if (!previous || weight > (previous.weight ?? 1)) requiredByCanonical.set(key, { id: `canonical:${key}`, name: item.name, weight });
  }
  const canonicalRequirements = [...requiredByCanonical.values()];
  const candidates = skills.filter((item) => item.classification === 'EXPLICIT').map((item) => {
    const key = normalizeSkillName(item.canonicalName);
    return { id: requiredByCanonical.has(key) ? `canonical:${key}` : `custom:${key}`, name: item.canonicalName };
  });
  const match = cosineSkillSimilarity(candidates, canonicalRequirements);
  const matchedNames = new Set((match?.matchedSkills ?? []).map(normalizeSkillName));
  return {
    match,
    matchingSkills: skills.filter((item) => item.classification === 'EXPLICIT' && matchedNames.has(normalizeSkillName(item.canonicalName))).map(({ canonicalName, evidence, confidence }) => ({ name: canonicalName, evidence, confidence })),
    missingRequirements: match?.missingSkills ?? required.map((item) => item.name),
    additionalSkills: skills.filter((item) => !requiredByCanonical.has(normalizeSkillName(item.canonicalName))).map(({ canonicalName, evidence, confidence, classification }) => ({ name: canonicalName, evidence, confidence, classification })),
  };
}
