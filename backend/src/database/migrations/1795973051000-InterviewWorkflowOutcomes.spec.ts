import { InterviewWorkflowOutcomes1795973051000 } from './1795973051000-InterviewWorkflowOutcomes';

describe('InterviewWorkflowOutcomes1795973051000', () => {
  function queryRunnerWithWorkflowData(hasWorkflowData: boolean) {
    const queryRunner: any = {
      isTransactionActive: false,
      startTransaction: jest.fn(async () => { queryRunner.isTransactionActive = true; }),
      commitTransaction: jest.fn(async () => { queryRunner.isTransactionActive = false; }),
      rollbackTransaction: jest.fn(async () => { queryRunner.isTransactionActive = false; }),
      query: jest.fn(async (sql: string) => sql.includes('SELECT EXISTS') ? [{ has_workflow_data: hasWorkflowData }] : []),
    };
    return queryRunner;
  }

  it('locks the interview table before checking workflow data and dropping columns', async () => {
    const queryRunner = queryRunnerWithWorkflowData(false);
    await new InterviewWorkflowOutcomes1795973051000().down(queryRunner);
    const statements = queryRunner.query.mock.calls.map(([sql]: [string]) => sql);
    expect(statements[0]).toBe('LOCK TABLE interviews IN ACCESS EXCLUSIVE MODE');
    expect(statements[1]).toContain('SELECT EXISTS');
    expect(statements[2]).toContain('DROP COLUMN attendance_recorded_at');
    expect(queryRunner.commitTransaction).toHaveBeenCalledTimes(1);
  });

  it('rolls back and preserves the workflow-data guard when data exists', async () => {
    const queryRunner = queryRunnerWithWorkflowData(true);
    await expect(new InterviewWorkflowOutcomes1795973051000().down(queryRunner))
      .rejects.toThrow('Refusing to remove interview workflow data.');
    const statements = queryRunner.query.mock.calls.map(([sql]: [string]) => sql);
    expect(statements[0]).toBe('LOCK TABLE interviews IN ACCESS EXCLUSIVE MODE');
    expect(statements.some((sql: string) => sql.includes('DROP COLUMN'))).toBe(false);
    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
  });
});
