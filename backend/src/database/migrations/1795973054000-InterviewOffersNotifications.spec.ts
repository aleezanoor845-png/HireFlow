import { InterviewOffersNotifications1795973054000 } from './1795973054000-InterviewOffersNotifications';

describe('InterviewOffersNotifications migration', () => {
  it('defines additive company-scoped kits, frozen interview snapshots, offers, history and notifications', async () => {
    const statements: string[] = [];
    const migration = new InterviewOffersNotifications1795973054000();
    await migration.up({ query: jest.fn(async (sql: string) => { statements.push(sql); return []; }) } as never);
    const sql = statements.join('\n');
    expect(sql).toContain('CREATE TABLE interview_kits');
    expect(sql).toContain('CREATE TABLE interview_question_templates');
    expect(sql).toContain('ALTER TABLE interviews ADD COLUMN interview_kit_snapshot jsonb');
    expect(sql).toContain('recommendation IN (');
    expect(sql).toContain('CREATE TABLE notifications');
    expect(sql).toContain('CREATE TABLE offer_status_history');
    expect(sql).toContain('offer_letters_status_check');
  });

  it('reverts only the schema it adds', async () => {
    const statements: string[] = [];
    await new InterviewOffersNotifications1795973054000().down({ query: jest.fn(async (sql: string) => { statements.push(sql); return []; }) } as never);
    expect(statements.some((sql) => sql.includes('DROP TABLE notifications'))).toBe(true);
    expect(statements.some((sql) => sql.includes('DROP COLUMN interview_kit_snapshot'))).toBe(true);
    expect(statements.every((sql) => !/DELETE FROM|TRUNCATE|DROP TABLE (users|applications|interviews)\b/i.test(sql))).toBe(true);
  });
});
