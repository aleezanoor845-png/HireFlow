import { ConflictException, NotFoundException } from '@nestjs/common';
import { Application } from '../../recruiter/entities/application.entity';
import { ApplicationStageHistory } from '../../recruiter/entities/application-stage-history.entity';
import { Job } from '../../recruiter/entities/job.entity';
import { CandidateProfile } from '../entities/candidate-profile.entity';
import { CandidateDatabasePlatform } from './candidate-database.platform';

function queryBuilder() {
  const builder: Record<string, jest.Mock> = {};
  for (const method of ['innerJoin', 'leftJoin', 'where', 'andWhere', 'select', 'orderBy', 'addOrderBy', 'offset', 'limit', 'setLock']) {
    builder[method] = jest.fn(() => builder);
  }
  builder.clone = jest.fn(() => builder);
  builder.getCount = jest.fn();
  builder.getRawMany = jest.fn();
  builder.getOne = jest.fn();
  return builder;
}

describe('CandidateDatabasePlatform application workflow', () => {
  const profiles = { findOneBy: jest.fn() };
  const jobs = { createQueryBuilder: jest.fn() };
  const skills = {};
  const jobSkills = {};
  const applications = { createQueryBuilder: jest.fn() };
  const history = { find: jest.fn() };
  const dataSource = { transaction: jest.fn(), getRepository: jest.fn() };
  const manager = { getRepository: jest.fn(), query: jest.fn().mockResolvedValue([]) };
  const platform = new CandidateDatabasePlatform(
    profiles as never,
    jobs as never,
    skills as never,
    jobSkills as never,
    applications as never,
    history as never,
    dataSource as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    dataSource.transaction.mockImplementation((work) => work(manager));
  });

  it('browses only published jobs and maps persisted job details', async () => {
    const pageQuery = queryBuilder();
    pageQuery.getCount.mockResolvedValue(1);
    pageQuery.getRawMany.mockResolvedValueOnce([{ id: 'job-1' }]);
    const resultQuery = queryBuilder();
    resultQuery.getRawMany.mockResolvedValue([{
      id: 'job-1', title: 'Backend Engineer', companyName: 'Harbor Works', location: 'Remote',
      employmentTypeCode: 'FULL_TIME', workModeCode: 'REMOTE', description: 'Build APIs.',
      postedAt: '2026-12-01T00:00:00.000Z', deadline: null, skillName: 'Node.js',
    }]);
    jobs.createQueryBuilder.mockReturnValueOnce(pageQuery).mockReturnValueOnce(resultQuery);

    const result = await platform.searchJobs({ page: 1, limit: 9, sort: 'newest' });

    expect(pageQuery.where).toHaveBeenCalledWith("job.status = 'PUBLISHED'");
    expect(result.items[0]).toMatchObject({ title: 'Backend Engineer', companyName: 'Harbor Works', requiredSkills: ['Node.js'], status: 'published' });
    expect(result.total).toBe(1);
  });

  it('loads job details only when the job is published and open', async () => {
    const query = queryBuilder();
    query.getRawMany.mockResolvedValue([{
      id: 'job-2', title: 'Designer', companyName: 'Tide Studio', location: 'Lahore',
      employmentTypeCode: 'CONTRACT', workModeCode: 'HYBRID', description: 'Design systems.',
      postedAt: '2026-12-02T00:00:00.000Z', deadline: null, skillName: null,
    }]);
    jobs.createQueryBuilder.mockReturnValue(query);

    const result = await platform.getJob('job-2');

    expect(query.where).toHaveBeenCalledWith("job.status = 'PUBLISHED'");
    expect(query.andWhere).toHaveBeenCalledWith('(job.deadline IS NULL OR job.deadline >= :now)', expect.any(Object));
    expect(result).toMatchObject({ id: 'job-2', title: 'Designer', companyName: 'Tide Studio' });
  });

  it('creates an application and its first history entry in one transaction for the authenticated profile', async () => {
    const jobQuery = queryBuilder();
    jobQuery.getOne.mockResolvedValue({ id: 'job-1' });
    const profile = { id: 'profile-1', userId: 'candidate-user-1' };
    const profileRepo = { findOneBy: jest.fn().mockResolvedValue(profile) };
    const app = { id: 'application-1', status: 'APPLIED', submittedAt: new Date('2026-12-03T12:00:00Z') };
    const applicationRepo = {
      create: jest.fn((value) => value),
      save: jest.fn().mockResolvedValue(app),
    };
    const historyRepo = { save: jest.fn().mockResolvedValue({}) };
    manager.getRepository.mockImplementation((entity) => {
      if (entity === Job) return { createQueryBuilder: jest.fn(() => jobQuery) };
      if (entity === CandidateProfile) return profileRepo;
      if (entity === Application) return applicationRepo;
      if (entity === ApplicationStageHistory) return historyRepo;
      throw new Error('Unexpected repository');
    });

    const result = await platform.submitApplication('candidate-user-1', {
      id: 'job-1', title: 'Engineer', companyName: 'Harbor Works', location: 'Remote',
      employmentType: 'Full-time', workMode: 'Remote', description: 'Build.', requiredSkills: [],
      postedAt: '2026-12-01T00:00:00.000Z', deadline: null, status: 'published',
    });

    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(profileRepo.findOneBy).toHaveBeenCalledWith({ userId: 'candidate-user-1' });
    expect(applicationRepo.create).toHaveBeenCalledWith({ candidateProfileId: 'profile-1', jobId: 'job-1', status: 'APPLIED' });
    expect(historyRepo.save).toHaveBeenCalledWith(expect.objectContaining({ applicationId: 'application-1', changedByUserId: 'candidate-user-1', newStatus: 'APPLIED' }));
    expect(result.status).toBe('Applied');
  });

  it('rejects a job that closed before the application transaction', async () => {
    const jobQuery = queryBuilder();
    jobQuery.getOne.mockResolvedValue(null);
    manager.getRepository.mockImplementation((entity) => entity === Job ? { createQueryBuilder: jest.fn(() => jobQuery) } : {});

    await expect(platform.submitApplication('candidate-user-1', {
      id: 'job-closed', title: 'Engineer', companyName: 'Harbor Works', location: 'Remote',
      employmentType: 'Full-time', workMode: 'Remote', description: 'Build.', requiredSkills: [],
      postedAt: '2026-12-01T00:00:00.000Z', deadline: null, status: 'published',
    })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('reports only the known duplicate-application constraint as a duplicate', async () => {
    const jobQuery = queryBuilder();
    jobQuery.getOne.mockResolvedValue({ id: 'job-1' });
    manager.getRepository.mockImplementation((entity) => {
      if (entity === Job) return { createQueryBuilder: jest.fn(() => jobQuery) };
      if (entity === CandidateProfile) return { findOneBy: jest.fn().mockResolvedValue({ id: 'profile-1' }) };
      if (entity === Application) return { create: jest.fn((value) => value), save: jest.fn().mockRejectedValue({ driverError: { code: '23505', constraint: 'applications_candidate_job_unique' } }) };
      if (entity === ApplicationStageHistory) return { save: jest.fn() };
      throw new Error('Unexpected repository');
    });

    await expect(platform.submitApplication('candidate-user-1', {
      id: 'job-1', title: 'Engineer', companyName: 'Harbor Works', location: 'Remote',
      employmentType: 'Full-time', workMode: 'Remote', description: 'Build.', requiredSkills: [],
      postedAt: '2026-12-01T00:00:00.000Z', deadline: null, status: 'published',
    })).rejects.toBeInstanceOf(ConflictException);
  });

  it('returns persisted application status and ordered stage history for the owner profile', async () => {
    profiles.findOneBy.mockResolvedValue({ id: 'profile-1' });
    const query = queryBuilder();
    query.getRawMany.mockResolvedValue([{
      id: 'application-1', jobId: 'job-1', status: 'SHORTLISTED', submittedAt: '2026-12-01T00:00:00.000Z',
      jobTitle: 'Engineer', companyName: 'Harbor Works',
    }]);
    applications.createQueryBuilder.mockReturnValue(query);
    history.find.mockResolvedValue([{
      id: 'history-1', applicationId: 'application-1', previousStatus: 'UNDER_REVIEW', newStatus: 'SHORTLISTED', note: 'Good match.',
      createdAt: new Date('2026-12-02T00:00:00Z'),
    }]);

    const result = await platform.listApplications('candidate-user-1');

    expect(profiles.findOneBy).toHaveBeenCalledWith({ userId: 'candidate-user-1' });
    expect(query.where).toHaveBeenCalledWith('application.candidateProfileId = :profileId', { profileId: 'profile-1' });
    expect(result[0]).toMatchObject({ status: 'Shortlisted', history: [{ stage: 'Shortlisted', note: 'Good match.' }] });
  });

  it('loads the authenticated Candidate interviews with schedule details and assigned interviewer names', async () => {
    profiles.findOneBy.mockResolvedValue({ id: 'profile-1' });
    const query = queryBuilder();
    query.getRawMany.mockResolvedValue([
      { id: 'interview-1', applicationId: 'application-1', startsAt: '2026-12-08T10:00:00Z', durationMinutes: 45, interviewType: 'VIDEO', status: 'SCHEDULED', location: null, meetingUrl: 'https://meeting.example/room', jobTitle: 'Engineer', companyName: 'Harbor Works', interviewerName: 'Ayesha Khan' },
      { id: 'interview-1', applicationId: 'application-1', startsAt: '2026-12-08T10:00:00Z', durationMinutes: 45, interviewType: 'VIDEO', status: 'SCHEDULED', location: null, meetingUrl: 'https://meeting.example/room', jobTitle: 'Engineer', companyName: 'Harbor Works', interviewerName: 'Abdul Ahad' },
    ]);
    dataSource.getRepository.mockReturnValue({ createQueryBuilder: jest.fn(() => query) });

    const result = await platform.listInterviews('candidate-user-1');

    expect(query.where).toHaveBeenCalledWith('application.candidateProfileId = :profileId', { profileId: 'profile-1' });
    expect(query.leftJoin).toHaveBeenCalledTimes(2);
    expect(result).toEqual([expect.objectContaining({
      id: 'interview-1', durationMinutes: 45, interviewType: 'Video interview', status: 'Scheduled',
      meetingUrl: 'https://meeting.example/room', interviewers: ['Ayesha Khan', 'Abdul Ahad'],
    })]);
  });
});
