import { IndustrySkillCatalog1795973053000 } from './1795973053000-IndustrySkillCatalog';

describe('IndustrySkillCatalog1795973053000', () => {
  it('inserts canonical industry skills without changing schema or overwriting existing entries', async () => {
    const query = jest.fn().mockResolvedValue(undefined);
    await new IndustrySkillCatalog1795973053000().up({ query } as never);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('ON CONFLICT (normalized_name) DO NOTHING'), expect.arrayContaining(['Communication', 'Professional skills']));
    expect(query).toHaveBeenCalledTimes(22);
  });

  it('keeps shared catalog entries used by a candidate or job during rollback', async () => {
    const query = jest.fn()
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce([{ used_by_candidates: true, used_by_jobs: false }]);
    await expect(new IndustrySkillCatalog1795973053000().down({ query, isTransactionActive: true } as never))
      .rejects.toThrow('Refusing to remove industry skills');
    expect(query).toHaveBeenNthCalledWith(1, 'LOCK TABLE candidate_skill, job_required_skills, skills IN SHARE ROW EXCLUSIVE MODE');
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('removes only its own unused catalog entries during rollback', async () => {
    const query = jest.fn().mockResolvedValue(undefined)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce([{ used_by_candidates: false, used_by_jobs: false }])
      .mockResolvedValueOnce(undefined);
    await new IndustrySkillCatalog1795973053000().down({ query, isTransactionActive: true } as never);
    expect(query.mock.calls[0][0]).toBe('LOCK TABLE candidate_skill, job_required_skills, skills IN SHARE ROW EXCLUSIVE MODE');
    expect(query.mock.calls[2][0]).toBe('DELETE FROM skills WHERE id = ANY($1::uuid[])');
  });

  it('wraps a standalone rollback check and delete in one transaction', async () => {
    const query = jest.fn().mockResolvedValue(undefined)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce([{ used_by_candidates: false, used_by_jobs: false }])
      .mockResolvedValueOnce(undefined);
    const startTransaction = jest.fn().mockResolvedValue(undefined);
    const commitTransaction = jest.fn().mockResolvedValue(undefined);
    const rollbackTransaction = jest.fn().mockResolvedValue(undefined);
    const queryRunner = { query, isTransactionActive: false, startTransaction, commitTransaction, rollbackTransaction };
    await new IndustrySkillCatalog1795973053000().down(queryRunner as never);
    expect(startTransaction).toHaveBeenCalledTimes(1);
    expect(commitTransaction).toHaveBeenCalledTimes(1);
    expect(rollbackTransaction).not.toHaveBeenCalled();
  });

  it('rolls back its standalone transaction when a skill reference prevents deletion', async () => {
    const query = jest.fn().mockResolvedValue(undefined)
      .mockResolvedValueOnce(undefined)
      .mockResolvedValueOnce([{ used_by_candidates: true, used_by_jobs: false }]);
    const rollbackTransaction = jest.fn().mockResolvedValue(undefined);
    let transactionActive = false;
    const queryRunner = {
      query,
      get isTransactionActive() { return transactionActive; },
      startTransaction: jest.fn(async () => { transactionActive = true; }),
      commitTransaction: jest.fn().mockResolvedValue(undefined),
      rollbackTransaction: jest.fn(async () => { transactionActive = false; rollbackTransaction(); }),
    };
    await expect(new IndustrySkillCatalog1795973053000().down(queryRunner as never))
      .rejects.toThrow('Refusing to remove industry skills');
    expect(rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledTimes(2);
  });
});
