import { InterviewEvaluation1795973049000 } from './1795973049000-InterviewEvaluation';

describe('InterviewEvaluation1795973049000', () => {
  it('creates interview, assignment, and evaluation tables linked to existing application and user records', async () => {
    const query = jest.fn().mockResolvedValue(undefined);
    await new InterviewEvaluation1795973049000().up({ query } as never);
    const sql = query.mock.calls.map(([statement]) => String(statement)).join('\n');
    expect(sql).toContain('CREATE TABLE interviews');
    expect(sql).toContain('REFERENCES applications(id) ON DELETE RESTRICT');
    expect(sql).toContain('REFERENCES users(id) ON DELETE RESTRICT');
    expect(sql).toContain('CREATE TABLE interview_assignments');
    expect(sql).toContain('CREATE TABLE interview_evaluations');
    expect(sql).toContain('interview_evaluation_assignment_fk');
    expect(sql).not.toContain('DROP TABLE');
  });

  it('refuses rollback when interview data exists', async () => {
    const query = jest.fn().mockResolvedValue([{ has_interviews: true, has_assignments: false, has_evaluations: false }]);
    await expect(new InterviewEvaluation1795973049000().down({ query } as never)).rejects.toThrow('Refusing to remove interview data');
    expect(query).toHaveBeenCalledTimes(1);
  });
});
