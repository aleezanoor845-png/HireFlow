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

  it('keeps the latest closed application visible and counts only upcoming interviews', async () => {
    const profile = { getProfile: jest.fn().mockResolvedValue({ completion: 20 }) };
    const skills = { list: jest.fn().mockResolvedValue([]) };
    const application = {
      id: 'rejected-app', jobId: 'job-1', jobTitle: 'Designer', companyName: 'Harbor',
      status: 'Rejected', submittedAt: '2026-10-01T10:00:00.000Z',
      history: [{ id: 'stage-1', stage: 'Rejected', note: null, changedAt: '2026-10-04T10:00:00.000Z' }],
    };
    const platform = {
      listApplications: jest.fn().mockResolvedValue([application]),
      listInterviews: jest.fn().mockResolvedValue([
        { id: 'upcoming', applicationId: 'rejected-app', jobTitle: 'Designer', companyName: 'Harbor', startsAt: new Date(Date.now() + 86400000).toISOString(), interviewType: 'Video', status: 'Scheduled' },
        { id: 'cancelled', applicationId: 'rejected-app', jobTitle: 'Designer', companyName: 'Harbor', startsAt: new Date(Date.now() + 172800000).toISOString(), interviewType: 'Video', status: 'Cancelled' },
        { id: 'past', applicationId: 'rejected-app', jobTitle: 'Designer', companyName: 'Harbor', startsAt: new Date(Date.now() - 86400000).toISOString(), interviewType: 'Video', status: 'Completed' },
      ]),
      listActivity: jest.fn().mockResolvedValue([]),
    };
    const service = new CandidateService(profile as never, skills as never, platform as never, { get: () => 'false' } as never);

    const dashboard = await service.getDashboard('candidate-1');

    expect(dashboard.currentApplication?.id).toBe('rejected-app');
    expect(dashboard.stats.interviews).toBe(1);
    expect(dashboard.upcomingInterviews.map((interview) => interview.id)).toEqual(['upcoming']);
  });

  it('keeps the dashboard available when the interview migration has not been applied', async () => {
    const profile = { getProfile: jest.fn().mockResolvedValue({ completion: 20 }) };
    const skills = { list: jest.fn().mockResolvedValue([]) };
    const platform = {
      listApplications: jest.fn().mockResolvedValue([]),
      listInterviews: jest.fn().mockRejectedValue({ driverError: { code: '42P01', message: 'relation "interviews" does not exist' } }),
      listActivity: jest.fn().mockResolvedValue([]),
    };
    const service = new CandidateService(profile as never, skills as never, platform as never, { get: () => 'false' } as never);

    const dashboard = await service.getDashboard('candidate-1');

    expect(dashboard.interviewsAvailable).toBe(false);
    expect(dashboard.upcomingInterviews).toEqual([]);
    expect(dashboard.stats.interviews).toBe(0);
  });

  it('returns a clear service-unavailable response for the interview page when its migration is missing', async () => {
    const platform = { listInterviews: jest.fn().mockRejectedValue({ driverError: { code: '42P01', message: 'relation "interviews" does not exist' } }) };
    const service = new CandidateService({} as never, {} as never, platform as never, {} as never);

    await expect(service.getInterviews('candidate-1')).rejects.toMatchObject({
      status: 503,
      message: 'Interview schedules are not available until interview database setup is complete.',
    });
  });
});
