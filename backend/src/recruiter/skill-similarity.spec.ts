import { cosineSkillSimilarity } from './skill-similarity';

describe('cosineSkillSimilarity', () => {
  it('returns an explainable cosine score and matched or missing skill names', () => {
    const result = cosineSkillSimilarity(
      [{ id: '1', name: 'TypeScript' }, { id: '2', name: 'React' }, { id: '3', name: 'SQL' }],
      [{ id: '1', name: 'TypeScript' }, { id: '2', name: 'React' }, { id: '4', name: 'Node.js' }],
    );

    expect(result).toEqual({
      method: 'weighted-cosine',
      score: 82,
      matchedSkills: ['React', 'TypeScript'],
      missingSkills: ['Node.js'],
      candidateSkillCount: 3,
      requiredSkillCount: 3,
    });
  });

  it('returns zero when a Candidate has no selected skills and the job has requirements', () => {
    expect(cosineSkillSimilarity([], [{ id: '1', name: 'TypeScript' }])).toMatchObject({
      score: 0,
      matchedSkills: [],
      missingSkills: ['TypeScript'],
    });
  });

  it('does not create a score for jobs without required skills', () => {
    expect(cosineSkillSimilarity([{ id: '1', name: 'TypeScript' }], [])).toBeNull();
  });

  it('counts each canonical skill once', () => {
    const result = cosineSkillSimilarity(
      [{ id: '1', name: 'TypeScript' }, { id: '1', name: 'TypeScript' }],
      [{ id: '1', name: 'TypeScript' }, { id: '1', name: 'TypeScript' }],
    );
    expect(result).toMatchObject({ score: 100, candidateSkillCount: 1, requiredSkillCount: 1 });
  });

  it('gives more influence to higher-importance required skills', () => {
    const high = cosineSkillSimilarity([{ id: '1', name: 'React' }], [{ id: '1', name: 'React', weight: 3 }, { id: '2', name: 'CSS', weight: 1 }]);
    const low = cosineSkillSimilarity([{ id: '2', name: 'CSS' }], [{ id: '1', name: 'React', weight: 3 }, { id: '2', name: 'CSS', weight: 1 }]);
    expect(high!.score).toBeGreaterThan(low!.score);
  });

  it('ignores candidate skills outside the required-skill dimensions', () => {
    const base = cosineSkillSimilarity([{ id: '1', name: 'React' }], [{ id: '1', name: 'React' }, { id: '2', name: 'CSS' }]);
    const withExtras = cosineSkillSimilarity([{ id: '1', name: 'React' }, { id: 'x', name: 'Unrelated' }], [{ id: '1', name: 'React' }, { id: '2', name: 'CSS' }]);
    expect(withExtras!.score).toBe(base!.score);
  });

  it('defaults missing or non-finite weights to one and clamps supported weights', () => {
    expect(cosineSkillSimilarity([{ id: '1', name: 'React' }], [{ id: '1', name: 'React' }, { id: '2', name: 'CSS', weight: Number.NaN }])).toMatchObject({ score: 71 });
    expect(cosineSkillSimilarity([{ id: '1', name: 'React' }], [{ id: '1', name: 'React', weight: 20 }])).toMatchObject({ score: 100 });
  });
});
