import { ConflictException } from '@nestjs/common';
import { CandidateDemoPlatform } from './candidate-demo.platform';

describe('CandidateDemoPlatform', () => {
  const userId = '3f11df2a-1a30-4d87-8b44-451f8d066001';
  const config = { get: (key: string, fallback?: string) => key === 'CANDIDATE_DEMO_ADAPTERS' ? 'true' : fallback ?? userId };
  let platform: CandidateDemoPlatform;

  beforeEach(() => { platform = new CandidateDemoPlatform(config as never); });

  it('filters published jobs by search and work mode', async () => {
    const result = await platform.searchJobs({ search: 'designer', workMode: 'Remote', page: 1, limit: 10, sort: 'newest' });
    expect(result.total).toBe(1);
    expect(result.items[0].companyName).toBe('Seaglass Studio');
  });

  it('prevents a candidate from applying to the same job twice', async () => {
    const job = await platform.getJob('job-api-04');
    expect(job).not.toBeNull();
    await platform.submitApplication(userId, job!);
    await expect(platform.submitApplication(userId, job!)).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns applications only for the requested candidate', async () => {
    const own = await platform.listApplications(userId);
    const other = await platform.listApplications('different-candidate');
    expect(own).toHaveLength(3);
    expect(other).toEqual([]);
  });
});
