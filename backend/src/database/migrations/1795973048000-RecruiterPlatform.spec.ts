import type { QueryRunner } from 'typeorm';
import { RecruiterPlatform1795973048000 } from './1795973048000-RecruiterPlatform';

describe('RecruiterPlatform1795973048000', () => {
  it('adds recruiter tables without changing Candidate records or CV data', async () => {
    const statements: string[] = [];
    const runner = { query: jest.fn(async (sql: string) => { statements.push(sql); return []; }) } as unknown as QueryRunner;
    await new RecruiterPlatform1795973048000().up(runner);
    const sql = statements.join('\n').toLowerCase();
    expect(sql).toContain('create table companies');
    expect(sql).toContain('create table company_memberships');
    expect(sql).toContain('create table jobs');
    expect(sql).toContain('create table applications');
    expect(sql).toContain('create table application_stage_history');
    expect(sql).toContain('insert into skills');
    expect(sql).not.toMatch(/\b(update|delete from)\s+(candidate_profile|candidate_skill)\b/);
    expect(sql).not.toMatch(/\b(drop|alter)\s+table\s+(candidate_profile|candidate_skill)\b/);
  });

  it('refuses rollback when company, Candidate skill, or added skill data exists', async () => {
    const runner = { query: jest.fn().mockResolvedValue([{ has_companies: false, has_candidate_skill_references: true, has_added_skills: false }]) } as unknown as QueryRunner;
    await expect(new RecruiterPlatform1795973048000().down(runner)).rejects.toThrow('Refusing to remove recruiter data or skills used by Candidate profiles.');
    expect(runner.query).toHaveBeenCalledTimes(1);
  });

  it('drops only the new tables in dependency order when the new data is empty', async () => {
    const statements: string[] = [];
    const runner = { query: jest.fn(async (sql: string) => { statements.push(sql); return [{ has_companies: false, has_candidate_skill_references: false, has_added_skills: false }]; }) } as unknown as QueryRunner;
    await new RecruiterPlatform1795973048000().down(runner);
    expect(statements.slice(1)).toEqual([
      'DROP TABLE application_stage_history',
      'DROP TABLE applications',
      'DROP TABLE job_required_skills',
      'DROP TABLE jobs',
      'DROP TABLE skills',
      'DROP TABLE company_memberships',
      'DROP TABLE companies',
    ]);
  });
});
