import type { QueryRunner } from 'typeorm';
import { CreateSharedUsers1795973047000 } from './1795973047000-CreateSharedUsers';

describe('CreateSharedUsers1795973047000', () => {
  it('creates the User table and backfills only existing Candidate IDs as pending accounts', async () => {
    const query = jest.fn().mockResolvedValue(undefined);
    const migration = new CreateSharedUsers1795973047000();

    await migration.up({ query } as unknown as QueryRunner);

    expect(query).toHaveBeenCalledTimes(2);
    expect(query.mock.calls[0][0]).toContain('CREATE TABLE users');
    expect(query.mock.calls[0][0]).toContain("role IN ('CANDIDATE', 'RECRUITER', 'INTERVIEWER', 'ADMIN')");
    expect(query.mock.calls[1][0]).toContain("SELECT user_id, 'CANDIDATE', 'PENDING'");
    expect(query.mock.calls[1][0]).toContain('FROM candidate_profile');
    expect(query.mock.calls[1][0]).not.toContain('UPDATE candidate_profile');
  });

  it('refuses to drop the User table when it contains identity data', async () => {
    const query = jest.fn().mockResolvedValue([{ has_users: true }]);
    const migration = new CreateSharedUsers1795973047000();

    await expect(migration.down({ query } as unknown as QueryRunner)).rejects.toThrow('Refusing to drop users');
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('drops the empty User table only when no rows exist', async () => {
    const query = jest.fn()
      .mockResolvedValueOnce([{ has_users: false }])
      .mockResolvedValueOnce(undefined);
    const migration = new CreateSharedUsers1795973047000();

    await migration.down({ query } as unknown as QueryRunner);

    expect(query).toHaveBeenLastCalledWith('DROP TABLE users');
  });
});
