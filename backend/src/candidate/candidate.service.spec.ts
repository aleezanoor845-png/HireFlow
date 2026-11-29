import { CandidateService } from './candidate.service';

describe('CandidateService dashboard summary', () => {
  it('counts non-terminal applications and highlights the most recently updated one', async () => {
    const profile = { getProfile: jest.fn().mockResolvedValue({ completion: 60 }) };
    const skills = { list: jest.fn().mockResolvedValue([{ id: 'skill-1' }]) };
    const applications = [
      {
        id: 'older-active', jobId: 'job-1', jobTitle: 'Frontend developer', companyName: 'Northstar',
        status: 'Applied', submittedAt: '2026-10-01T10:00:00.000Z',
        history: [{ id: 'stage-1', stage: 'Applied', note: null, changedAt: '2026-10-01T10:00:00.000Z' }],
      },
      {
        id: 'recent-active', jobId: 'job-2', jobTitle: 'Product designer', companyName: 'Seaglass',
        status: 'Interview Scheduled', submittedAt: '2026-10-02T10:00:00.000Z',
        history: [{ id: 'stage-2', stage: 'Interview Scheduled', note: null, changedAt: '2026-10-05T10:00:00.000Z' }],
      },
      {
        id: 'closed', jobId: 'job-3', jobTitle: 'UX designer', companyName: 'Harbor',
        status: 'rejected', submittedAt: '2026-10-03T10:00:00.000Z',
        history: [{ id: 'stage-3', stage: 'Rejected', note: null, changedAt: '2026-10-04T10:00:00.000Z' }],
      },
    ];
    const platform = {
      listApplications: jest.fn().mockResolvedValue(applications),
      listInterviews: jest.fn().mockResolvedValue([]),
      listActivity: jest.fn().mockResolvedValue([]),
    };
    const config = { get: () => 'false' };
    const service = new CandidateService(profile as never, skills as never, platform as never, config as never);

    const dashboard = await service.getDashboard('candidate-1', 'Aleeza');

    expect(dashboard.candidateName).toBe('Aleeza');
    expect(dashboard.stats).toEqual({ totalApplications: 3, interviews: 0, inProgress: 2 });
    expect(dashboard.currentApplication?.id).toBe('recent-active');
    expect(dashboard.developmentData).toBe(false);
  });
});
