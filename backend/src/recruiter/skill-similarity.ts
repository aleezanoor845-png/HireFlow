export interface SkillVectorEntry {
  id: string;
  name: string;
  weight?: number;
}

export interface SkillSimilarity {
  method: 'weighted-cosine';
  score: number;
  matchedSkills: string[];
  missingSkills: string[];
  candidateSkillCount: number;
  requiredSkillCount: number;
}

export function cosineSkillSimilarity(
  candidateSkills: SkillVectorEntry[],
  requiredSkills: SkillVectorEntry[],
): SkillSimilarity | null {
  const candidateById = new Map(candidateSkills.map((skill) => [skill.id, skill]));
  const requiredById = new Map(requiredSkills.map((skill) => [skill.id, {
    ...skill,
    weight: Math.max(1, Math.min(3, Number.isFinite(skill.weight) ? Math.trunc(skill.weight!) : 1)),
  }]));
  if (!requiredById.size) return null;

  const required = [...requiredById.values()];
  const candidateVector = required.map((skill) => candidateById.has(skill.id) ? skill.weight : 0);
  const requiredVector = required.map((skill) => skill.weight);
  const dotProduct = candidateVector.reduce((sum, value, index) => sum + value * requiredVector[index], 0);
  const candidateMagnitude = Math.sqrt(candidateVector.reduce((sum, value) => sum + value ** 2, 0));
  const requiredMagnitude = Math.sqrt(requiredVector.reduce((sum, value) => sum + value ** 2, 0));
  const score = candidateMagnitude && requiredMagnitude ? Math.round((dotProduct / (candidateMagnitude * requiredMagnitude)) * 100) : 0;
  const matched = required.filter((skill) => candidateById.has(skill.id));

  return {
    method: 'weighted-cosine',
    score,
    matchedSkills: matched.map((skill) => skill.name).sort((a, b) => a.localeCompare(b)),
    missingSkills: required
      .filter((skill) => !candidateById.has(skill.id))
      .map((skill) => skill.name)
      .sort((a, b) => a.localeCompare(b)),
    candidateSkillCount: candidateById.size,
    requiredSkillCount: requiredById.size,
  };
}
