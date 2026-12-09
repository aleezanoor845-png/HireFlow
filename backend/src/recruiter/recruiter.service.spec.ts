import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Application } from './entities/application.entity';
import { ApplicationStageHistory } from './entities/application-stage-history.entity';
import { Company } from './entities/company.entity';
import { CompanyMembership } from './entities/company-membership.entity';
import { Job } from './entities/job.entity';
import { JobRequiredSkill } from './entities/job-required-skill.entity';
import { RecruiterService } from './recruiter.service';

function queryBuilder() {
  const builder: Record<string, jest.Mock> = {};
  for (const method of ['innerJoin', 'leftJoin', 'where', 'select', 'orderBy', 'setLock']) {
    builder[method] = jest.fn(() => builder);
  }
  builder.getRawMany = jest.fn();
  builder.getOne = jest.fn();
  return builder;
}

describe('RecruiterService workflow', () => {
  const memberships = { findOneBy: jest.fn() };
  const companies = { findOne: jest.fn(), findOneBy: jest.fn(), findOneByOrFail: jest.fn(), save: jest.fn() };
  const jobs = { findOneBy: jest.fn() };
  const skills = { countBy: jest.fn() };
  const jobSkills = { createQueryBuilder: jest.fn() };
  const applications = { createQueryBuilder: jest.fn() };
  const history = { find: jest.fn() };
  const candidateSkills = { createQueryBuilder: jest.fn() };
  const transactionRepositories = new Map<unknown, unknown>();
  const manager = { getRepository: jest.fn((entity: unknown) => transactionRepositories.get(entity)), query: jest.fn().mockResolvedValue([]) };
  const dataSource = { transaction: jest.fn((work: (value: { getRepository: jest.Mock }) => unknown) => work(manager)) };
  const service = new RecruiterService(
    dataSource as never,
    companies as never,
    memberships as never,
    jobs as never,
    skills as never,
    jobSkills as never,
    applications as never,
    history as never,
    candidateSkills as never,
  );

  beforeEach(() => {
    jest.clearAllMocks();
    transactionRepositories.clear();
    dataSource.transaction.mockImplementation((work) => work(manager));
  });

  it('does not reveal a company to a non-member', async () => {
    memberships.findOneBy.mockResolvedValue(null);
    await expect(service.getCompany('user-1', 'company-1')).rejects.toBeInstanceOf(NotFoundException);
    expect(companies.findOneBy).not.toHaveBeenCalled();
  });

  it('does not allow ordinary recruiters to edit company details', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'RECRUITER' });
    await expect(service.updateCompany('user-1', 'company-1', { name: 'Harbor Works' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(companies.save).not.toHaveBeenCalled();
  });

  it('allows a company owner to update company details', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'OWNER' });
    companies.findOne.mockResolvedValue(null);
    companies.findOneBy.mockResolvedValue({ id: 'company-1', name: 'Harbor Works', description: null, website: null, industry: null, location: null });
    const companyRepository = { save: jest.fn(async (company) => company) };
    transactionRepositories.set(Company, companyRepository);
    const result = await service.updateCompany('user-1', 'company-1', { name: 'Harbor & Pine' });
    expect(result.name).toBe('Harbor & Pine');
    expect(companyRepository.save).toHaveBeenCalledTimes(1);
  });

  it('rejects a duplicate company name without creating another workspace', async () => {
    manager.query.mockImplementation(async (sql: string) => sql.includes('SELECT id FROM companies') ? [{ id: 'company-existing' }] : []);
    await expect(service.createCompany('user-1', { name: 'nora' })).rejects.toBeInstanceOf(ConflictException);
    expect(manager.query).toHaveBeenNthCalledWith(1, 'SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', ['nora']);
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects a past application deadline before saving a job', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'OWNER' });
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
    const yesterday = new Date(`${today}T00:00:00.000Z`);
    yesterday.setUTCDate(yesterday.getUTCDate() - 1);
    const deadline = yesterday.toISOString().slice(0, 10);
    await expect(service.createJob('user-1', 'company-1', {
      title: 'Frontend Engineer', description: 'Build accessible product interfaces with a collaborative engineering team.',
      location: 'Islamabad', employmentType: 'FULL_TIME', workMode: 'HYBRID', deadline,
    })).rejects.toBeInstanceOf(ConflictException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it('keeps a closed role that has application history', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'OWNER' });
    const builder = queryBuilder();
    builder.getOne.mockResolvedValue({ id: 'job-1', companyId: 'company-1', status: 'CLOSED' });
    transactionRepositories.set(Job, { createQueryBuilder: jest.fn(() => builder), remove: jest.fn() });
    transactionRepositories.set(Application, { countBy: jest.fn().mockResolvedValue(1) });
    await expect(service.deleteJob('user-1', 'company-1', 'job-1')).rejects.toBeInstanceOf(ConflictException);
    expect(builder.setLock).toHaveBeenCalledWith('pessimistic_write');
  });

  it('deletes a closed role only after confirming it has no applications', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'OWNER' });
    const job = { id: 'job-1', companyId: 'company-1', status: 'CLOSED' };
    const builder = queryBuilder();
    builder.getOne.mockResolvedValue(job);
    const remove = jest.fn().mockResolvedValue(job);
    transactionRepositories.set(Job, { createQueryBuilder: jest.fn(() => builder), remove });
    transactionRepositories.set(Application, { countBy: jest.fn().mockResolvedValue(0) });
    const skillLinks = { delete: jest.fn().mockResolvedValue(undefined) };
    transactionRepositories.set(JobRequiredSkill, skillLinks);
    await expect(service.deleteJob('user-1', 'company-1', 'job-1')).resolves.toEqual({ deleted: true });
    expect(skillLinks.delete).toHaveBeenCalledWith({ jobId: 'job-1' });
    expect(remove).toHaveBeenCalledWith(job);
  });

  it('creates a draft with required skills and publishes it for an authorized company', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'OWNER' });
    skills.countBy.mockResolvedValue(1);
    const jobRepository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ id: 'job-1', ...value })),
    };
    const requiredSkillRepository = { insert: jest.fn().mockResolvedValue(undefined) };
    transactionRepositories.set(Job, jobRepository);
    transactionRepositories.set(JobRequiredSkill, requiredSkillRepository);
    const skillQuery = queryBuilder();
    skillQuery.getRawMany.mockResolvedValue([{ id: 'skill-1', name: 'React', category: 'Frontend' }]);
    jobSkills.createQueryBuilder.mockReturnValue(skillQuery);

    await service.createJob('user-1', 'company-1', {
      title: 'Frontend Engineer', description: 'Build accessible product interfaces.', location: 'Remote',
      employmentType: 'FULL_TIME', workMode: 'REMOTE', requiredSkillIds: ['skill-1'],
    });
    expect(jobRepository.save).toHaveBeenCalledWith(expect.objectContaining({ companyId: 'company-1', createdByUserId: 'user-1', status: 'DRAFT' }));
    expect(requiredSkillRepository.insert).toHaveBeenCalledWith([{ jobId: 'job-1', skillId: 'skill-1' }]);

    const draft = { id: 'job-1', companyId: 'company-1', title: 'Frontend Engineer', description: 'Build interfaces.', location: 'Remote', employmentType: 'FULL_TIME', workMode: 'REMOTE', status: 'DRAFT', deadline: null, postedAt: null };
    jobs.findOneBy.mockResolvedValue(draft);
    jobRepository.save.mockImplementation(async (value) => value);
    await service.updateJob('user-1', 'company-1', 'job-1', { status: 'PUBLISHED' });
    expect(draft.status).toBe('PUBLISHED');
    expect(draft.postedAt).toBeInstanceOf(Date);
  });

  it('lists only applications belonging to an authorized company and includes saved stage history', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'RECRUITER' });
    const query = queryBuilder();
    query.getRawMany.mockResolvedValue([{ id: 'application-1', jobId: 'job-1', candidateProfileId: 'profile-1', jobTitle: 'Engineer', candidateName: 'Candidate' }]);
    applications.createQueryBuilder.mockReturnValue(query);
    history.find.mockResolvedValue([{ applicationId: 'application-1', newStatus: 'UNDER_REVIEW' }]);
    const candidateSkillQuery = queryBuilder();
    candidateSkillQuery.getRawMany.mockResolvedValue([{ candidateProfileId: 'profile-1', skillId: 'skill-1', skillName: 'React' }]);
    candidateSkills.createQueryBuilder.mockReturnValue(candidateSkillQuery);
    const requiredSkillQuery = queryBuilder();
    requiredSkillQuery.getRawMany.mockResolvedValue([{ jobId: 'job-1', skillId: 'skill-1', skillName: 'React' }]);
    jobSkills.createQueryBuilder.mockReturnValue(requiredSkillQuery);

    const result = await service.listApplications('user-1', 'company-1');

    expect(query.where).toHaveBeenCalledWith('job.companyId = :companyId', { companyId: 'company-1' });
    expect(result[0].history).toEqual([{ applicationId: 'application-1', newStatus: 'UNDER_REVIEW' }]);
    expect(result[0].skillMatch).toMatchObject({ method: 'weighted-cosine', score: 100, matchedSkills: ['React'], missingSkills: [] });
  });

  it('updates a valid application stage and saves its history in the same transaction', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'RECRUITER' });
    const application = { id: 'application-1', status: 'APPLIED' };
    const applicationQuery = queryBuilder();
    applicationQuery.getOne.mockResolvedValue(application);
    const applicationRepository = { createQueryBuilder: jest.fn(() => applicationQuery), save: jest.fn(async (value) => value) };
    const historyRepository = { save: jest.fn().mockResolvedValue({}) };
    transactionRepositories.set(Application, applicationRepository);
    transactionRepositories.set(ApplicationStageHistory, historyRepository);

    const result = await service.updateApplicationStage('user-1', 'company-1', 'application-1', { status: 'UNDER_REVIEW', note: 'Review started.' });

    expect(result.status).toBe('UNDER_REVIEW');
    expect(historyRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      applicationId: 'application-1', changedByUserId: 'user-1', previousStatus: 'APPLIED', newStatus: 'UNDER_REVIEW', note: 'Review started.',
    }));
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
  });

  it('rejects an invalid stage jump without changing the application or history', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'RECRUITER' });
    const applicationQuery = queryBuilder();
    applicationQuery.getOne.mockResolvedValue({ id: 'application-1', status: 'APPLIED' });
    const applicationRepository = { createQueryBuilder: jest.fn(() => applicationQuery), save: jest.fn() };
    const historyRepository = { save: jest.fn() };
    transactionRepositories.set(Application, applicationRepository);
    transactionRepositories.set(ApplicationStageHistory, historyRepository);

    await expect(service.updateApplicationStage('user-1', 'company-1', 'application-1', { status: 'HIRED' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(applicationRepository.save).not.toHaveBeenCalled();
    expect(historyRepository.save).not.toHaveBeenCalled();
  });

  it('requires interview creation rather than a manual stage update to mark an application scheduled', async () => {
    memberships.findOneBy.mockResolvedValue({ membershipRole: 'RECRUITER' });
    const applicationQuery = queryBuilder();
    applicationQuery.getOne.mockResolvedValue({ id: 'application-1', status: 'SHORTLISTED' });
    const applicationRepository = { createQueryBuilder: jest.fn(() => applicationQuery), save: jest.fn() };
    transactionRepositories.set(Application, applicationRepository);
    await expect(service.updateApplicationStage('user-1', 'company-1', 'application-1', { status: 'INTERVIEW_SCHEDULED' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(applicationRepository.save).not.toHaveBeenCalled();
  });

  it('does not allow a recruiter outside the company to change an application', async () => {
    memberships.findOneBy.mockResolvedValue(null);
    await expect(service.updateApplicationStage('user-2', 'company-1', 'application-1', { status: 'UNDER_REVIEW' }))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });
});
