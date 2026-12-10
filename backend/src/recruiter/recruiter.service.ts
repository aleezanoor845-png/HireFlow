import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, ILike, In, Repository } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { CandidateProfile } from '../candidate/entities/candidate-profile.entity';
import { CandidateSkill } from '../candidate/entities/candidate-skill.entity';
import { Application, type ApplicationStatus } from './entities/application.entity';
import { ApplicationStageHistory } from './entities/application-stage-history.entity';
import { Company } from './entities/company.entity';
import { CompanyMembership } from './entities/company-membership.entity';
import { Job } from './entities/job.entity';
import { JobRequiredSkill } from './entities/job-required-skill.entity';
import { Skill } from './entities/skill.entity';
import { CreateCompanyDto } from './dto/create-company.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { CreateJobDto } from './dto/create-job.dto';
import { UpdateJobDto } from './dto/update-job.dto';
import { UpdateApplicationStageDto } from './dto/update-application-stage.dto';
import { cosineSkillSimilarity } from './skill-similarity';

const FINAL_STAGES: ApplicationStatus[] = ['HIRED', 'REJECTED', 'WITHDRAWN'];

function currentCalendarDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
}

function validateDeadline(deadline?: string | null) {
  if (!deadline) return;
  const parsed = new Date(`${deadline.slice(0, 10)}T00:00:00.000Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== deadline.slice(0, 10) || deadline.slice(0, 10) < currentCalendarDate()) {
    throw new ConflictException('Application deadline must be today or a future date.');
  }
}
export const APPLICATION_STAGE_TRANSITIONS: Record<ApplicationStatus, readonly ApplicationStatus[]> = {
  APPLIED: ['UNDER_REVIEW', 'SHORTLISTED', 'REJECTED'],
  UNDER_REVIEW: ['SHORTLISTED', 'OFFERED', 'REJECTED'],
  SHORTLISTED: ['OFFERED', 'REJECTED'],
  INTERVIEW_SCHEDULED: ['OFFERED', 'REJECTED'],
  OFFERED: ['HIRED', 'REJECTED'],
  HIRED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

@Injectable()
export class RecruiterService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Company) private readonly companies: Repository<Company>,
    @InjectRepository(CompanyMembership) private readonly memberships: Repository<CompanyMembership>,
    @InjectRepository(Job) private readonly jobs: Repository<Job>,
    @InjectRepository(Skill) private readonly skills: Repository<Skill>,
    @InjectRepository(JobRequiredSkill) private readonly jobSkills: Repository<JobRequiredSkill>,
    @InjectRepository(Application) private readonly applications: Repository<Application>,
    @InjectRepository(ApplicationStageHistory) private readonly history: Repository<ApplicationStageHistory>,
    @InjectRepository(CandidateSkill) private readonly candidateSkills: Repository<CandidateSkill>,
  ) {}

  async dashboard(userId: string) {
    const companies = await this.listCompanies(userId);
    const summaries = await Promise.all(companies.map(async (company) => {
      const [jobCount, publishedCount, applicationCount] = await Promise.all([
        this.jobs.countBy({ companyId: company.id }),
        this.jobs.countBy({ companyId: company.id, status: 'PUBLISHED' }),
        this.applications.createQueryBuilder('application')
          .innerJoin(Job, 'job', 'job.id = application.jobId')
          .where('job.companyId = :companyId', { companyId: company.id })
          .andWhere("application.status NOT IN ('HIRED', 'REJECTED', 'WITHDRAWN')")
          .getCount(),
      ]);
      return { ...company, jobCount, publishedCount, applicationCount };
    }));
    return {
      companies: summaries,
      totals: {
        companies: summaries.length,
        jobs: summaries.reduce((sum, item) => sum + item.jobCount, 0),
        publishedJobs: summaries.reduce((sum, item) => sum + item.publishedCount, 0),
        applications: summaries.reduce((sum, item) => sum + item.applicationCount, 0),
      },
    };
  }

  async listCompanies(userId: string) {
    const rows = await this.memberships.createQueryBuilder('membership')
      .innerJoin(Company, 'company', 'company.id = membership.companyId')
      .where('membership.userId = :userId', { userId })
      .select(['company.id AS id', 'company.name AS name', 'company.description AS description', 'company.website AS website', 'company.industry AS industry', 'company.location AS location', 'company.createdAt AS "createdAt"', 'membership.membershipRole AS "membershipRole"'])
      .orderBy('company.name', 'ASC')
      .getRawMany();
    return rows;
  }

  async createCompany(userId: string, dto: CreateCompanyDto) {
    const name = dto.name.trim().replace(/\s+/g, ' ');
    return this.dataSource.transaction(async (manager) => {
      await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [name.toLocaleLowerCase()]);
      const duplicates = await manager.query('SELECT id FROM companies WHERE LOWER(name) = LOWER($1) LIMIT 1', [name]);
      if (duplicates.length) throw new ConflictException('A company with this name already exists.');
      const company = await manager.getRepository(Company).save(manager.getRepository(Company).create({
        name,
        description: dto.description?.trim() || null,
        website: dto.website || null,
        industry: dto.industry?.trim() || null,
        location: dto.location?.trim() || null,
        createdByUserId: userId,
      }));
      await manager.getRepository(CompanyMembership).save({ companyId: company.id, userId, membershipRole: 'OWNER' });
      return { ...company, membershipRole: 'OWNER' };
    });
  }

  async getCompany(userId: string, companyId: string) {
    await this.requireMembership(userId, companyId);
    const company = await this.companies.findOneBy({ id: companyId });
    if (!company) throw new NotFoundException('Company not found.');
    return company;
  }

  async updateCompany(userId: string, companyId: string, dto: UpdateCompanyDto) {
    const membership = await this.requireMembership(userId, companyId);
    if (membership.membershipRole === 'RECRUITER') throw new ForbiddenException('Only company owners and hiring managers can edit company details.');
    const company = await this.getCompany(userId, companyId);
    const nameChanged = dto.name !== undefined && dto.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase() !== company.name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
    Object.assign(company, {
      ...(dto.name !== undefined && { name: dto.name }),
      ...(dto.description !== undefined && { description: dto.description?.trim() || null }),
      ...(dto.website !== undefined && { website: dto.website || null }),
      ...(dto.industry !== undefined && { industry: dto.industry?.trim() || null }),
      ...(dto.location !== undefined && { location: dto.location?.trim() || null }),
    });
    if (nameChanged && dto.name) {
      return this.dataSource.transaction(async (manager) => {
        const normalizedName = dto.name!.trim().replace(/\s+/g, ' ');
        await manager.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [normalizedName.toLocaleLowerCase()]);
        const duplicates = await manager.query('SELECT id FROM companies WHERE LOWER(name) = LOWER($1) AND id <> $2 LIMIT 1', [normalizedName, companyId]);
        if (duplicates.length) throw new ConflictException('A company with this name already exists.');
        return manager.getRepository(Company).save(company);
      });
    }
    return this.companies.save(company);
  }

  async listSkills() {
    return this.skills.find({ order: { category: 'ASC', name: 'ASC' } });
  }

  async listJobs(userId: string, companyId: string) {
    await this.requireMembership(userId, companyId);
    const rows = await this.jobs.createQueryBuilder('job')
      .leftJoin(JobRequiredSkill, 'required', 'required.jobId = job.id')
      .leftJoin(Skill, 'skill', 'skill.id = required.skillId')
      .where('job.companyId = :companyId', { companyId })
      .select(['job.id AS id', 'job.title AS title', 'job.description AS description', 'job.location AS location', 'job.employmentType AS "employmentType"', 'job.workMode AS "workMode"', 'job.status AS status', 'job.deadline AS deadline', 'job.postedAt AS "postedAt"', 'job.createdAt AS "createdAt"', 'skill.id AS "skillId"', 'skill.name AS "skillName"'])
      .orderBy('job.createdAt', 'DESC')
      .getRawMany();
    return this.groupJobs(rows);
  }

  async createJob(userId: string, companyId: string, dto: CreateJobDto) {
    await this.requireMembership(userId, companyId);
    validateDeadline(dto.deadline);
    const skillIds = dto.requiredSkillIds ?? [];
    await this.assertSkillsExist(skillIds);
    const job = await this.dataSource.transaction(async (manager) => {
      const jobs = manager.getRepository(Job);
      const created = await jobs.save(jobs.create({
        companyId,
        createdByUserId: userId,
        title: dto.title,
        description: dto.description,
        location: dto.location,
        employmentType: dto.employmentType,
        workMode: dto.workMode,
        deadline: dto.deadline ? new Date(dto.deadline) : null,
        postedAt: null,
        status: 'DRAFT',
      }));
      if (skillIds.length) await manager.getRepository(JobRequiredSkill).insert(skillIds.map((skillId) => ({ jobId: created.id, skillId })));
      return created;
    });
    return { ...job, requiredSkills: await this.skillItemsFor(job.id) };
  }

  async updateJob(userId: string, companyId: string, jobId: string, dto: UpdateJobDto) {
    await this.requireMembership(userId, companyId);
    validateDeadline(dto.deadline);
    const job = await this.jobs.findOneBy({ id: jobId, companyId });
    if (!job) throw new NotFoundException('Job not found for this company.');
    const skillIds = dto.requiredSkillIds;
    if (skillIds) await this.assertSkillsExist(skillIds);
    if (job.status === 'CLOSED' && dto.status && dto.status !== 'CLOSED') throw new ConflictException('Closed jobs cannot be reopened. Create a new job instead.');
    if (dto.status === 'PUBLISHED' && job.status !== 'PUBLISHED') job.postedAt = new Date();
    Object.assign(job, {
      ...(dto.title !== undefined && { title: dto.title }),
      ...(dto.description !== undefined && { description: dto.description }),
      ...(dto.location !== undefined && { location: dto.location }),
      ...(dto.employmentType !== undefined && { employmentType: dto.employmentType }),
      ...(dto.workMode !== undefined && { workMode: dto.workMode }),
      ...(dto.deadline !== undefined && { deadline: dto.deadline ? new Date(dto.deadline) : null }),
      ...(dto.status !== undefined && { status: dto.status }),
    });
    if (job.status === 'PUBLISHED' && !job.postedAt) job.postedAt = new Date();
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(Job).save(job);
      if (skillIds) {
        const links = manager.getRepository(JobRequiredSkill);
        await links.delete({ jobId });
        if (skillIds.length) await links.insert(skillIds.map((skillId) => ({ jobId, skillId })));
      }
    });
    return { ...job, requiredSkills: await this.skillItemsFor(job.id) };
  }

  async deleteJob(userId: string, companyId: string, jobId: string) {
    await this.requireMembership(userId, companyId);
    return this.dataSource.transaction(async (manager) => {
      const jobs = manager.getRepository(Job);
      const job = await jobs.createQueryBuilder('job').where('job.id = :jobId AND job.companyId = :companyId', { jobId, companyId }).setLock('pessimistic_write').getOne();
      if (!job) throw new NotFoundException('Job not found for this company.');
      if (job.status !== 'CLOSED') throw new ConflictException('Only closed roles can be deleted.');
      const applicationCount = await manager.getRepository(Application).countBy({ jobId });
      if (applicationCount) throw new ConflictException('This role has applications and must remain in the company history.');
      await manager.getRepository(JobRequiredSkill).delete({ jobId });
      await jobs.remove(job);
      return { deleted: true };
    });
  }

  async listApplications(userId: string, companyId: string, jobId?: string) {
    await this.requireMembership(userId, companyId);
    const query = this.applications.createQueryBuilder('application')
      .innerJoin(Job, 'job', 'job.id = application.jobId')
      .innerJoin(CandidateProfile, 'profile', 'profile.id = application.candidateProfileId')
      .leftJoin(User, 'candidate', 'candidate.id = profile.userId')
      .where('job.companyId = :companyId', { companyId });
    if (jobId) query.andWhere('application.jobId = :jobId', { jobId });
    const rows = await query
      .select(['application.id AS id', 'application.status AS status', 'application.submittedAt AS "submittedAt"', 'application.updatedAt AS "updatedAt"', 'job.id AS "jobId"', 'job.title AS "jobTitle"', 'profile.id AS "candidateProfileId"', 'profile.currentTitle AS "candidateTitle"', 'profile.location AS "candidateLocation"', 'profile.professionalSummary AS "candidateSummary"', 'candidate.fullName AS "candidateName"'])
      .orderBy('application.submittedAt', 'DESC')
      .getRawMany();
    const ids = rows.map((row) => row.id);
    const history = ids.length ? await this.history.find({ where: { applicationId: In(ids) }, order: { createdAt: 'ASC' } }) : [];
    const historyByApplication = new Map<string, ApplicationStageHistory[]>();
    for (const item of history) historyByApplication.set(item.applicationId, [...(historyByApplication.get(item.applicationId) ?? []), item]);
    const profileIds = [...new Set(rows.map((row) => row.candidateProfileId))];
    const jobIds = [...new Set(rows.map((row) => row.jobId))];
    const [candidateSkillRows, requiredSkillRows] = profileIds.length && jobIds.length
      ? await Promise.all([
        this.candidateSkills.createQueryBuilder('candidateSkill')
          .innerJoin(Skill, 'skill', 'skill.id = candidateSkill.skillId')
          .where('candidateSkill.candidateProfileId IN (:...profileIds)', { profileIds })
          .select(['candidateSkill.candidateProfileId AS "candidateProfileId"', 'skill.id AS "skillId"', 'skill.name AS "skillName"'])
          .getRawMany(),
        this.jobSkills.createQueryBuilder('required')
          .innerJoin(Skill, 'skill', 'skill.id = required.skillId')
          .where('required.jobId IN (:...jobIds)', { jobIds })
          .select(['required.jobId AS "jobId"', 'skill.id AS "skillId"', 'skill.name AS "skillName"', 'required.weight AS weight'])
          .getRawMany(),
      ])
      : [[], []];
    const candidateSkillsByProfile = new Map<string, Array<{ id: string; name: string }>>();
    for (const row of candidateSkillRows) {
      candidateSkillsByProfile.set(row.candidateProfileId, [
        ...(candidateSkillsByProfile.get(row.candidateProfileId) ?? []),
        { id: row.skillId, name: row.skillName },
      ]);
    }
    const requiredSkillsByJob = new Map<string, Array<{ id: string; name: string; weight: number }>>();
    for (const row of requiredSkillRows) {
      requiredSkillsByJob.set(row.jobId, [
        ...(requiredSkillsByJob.get(row.jobId) ?? []),
        { id: row.skillId, name: row.skillName, weight: Number(row.weight ?? 1) },
      ]);
    }
    return rows.map((row) => ({
      ...row,
      history: historyByApplication.get(row.id) ?? [],
      skillMatch: cosineSkillSimilarity(
        candidateSkillsByProfile.get(row.candidateProfileId) ?? [],
        requiredSkillsByJob.get(row.jobId) ?? [],
      ),
    }));
  }

  async updateApplicationStage(userId: string, companyId: string, applicationId: string, dto: UpdateApplicationStageDto) {
    await this.requireMembership(userId, companyId);
    return this.dataSource.transaction(async (manager) => {
      const applications = manager.getRepository(Application);
      const application = await applications.createQueryBuilder('application')
        .innerJoin(Job, 'job', 'job.id = application.jobId')
        .where('application.id = :applicationId AND job.companyId = :companyId', { applicationId, companyId })
        .setLock('pessimistic_write')
        .getOne();
      if (!application) throw new NotFoundException('Application not found for this company.');
      if (FINAL_STAGES.includes(application.status)) throw new ConflictException('This application is already in a final stage.');
      if (!APPLICATION_STAGE_TRANSITIONS[application.status].includes(dto.status)) {
        throw new ConflictException('This application cannot move to the selected stage.');
      }
      const previousStatus = application.status;
      application.status = dto.status;
      await applications.save(application);
      await manager.getRepository(ApplicationStageHistory).save({
        applicationId,
        changedByUserId: userId,
        previousStatus,
        newStatus: dto.status,
        note: dto.note?.trim() || null,
      });
      return application;
    });
  }

  private async requireMembership(userId: string, companyId: string) {
    const membership = await this.memberships.findOneBy({ userId, companyId });
    if (!membership) throw new NotFoundException('Company not found.');
    return membership;
  }

  private async assertSkillsExist(skillIds: string[]) {
    if (!skillIds.length) return;
    const count = await this.skills.countBy({ id: In(skillIds) });
    if (count !== new Set(skillIds).size) throw new NotFoundException('One or more selected skills are not available.');
  }

  private async skillItemsFor(jobId: string) {
    const rows = await this.jobSkills.createQueryBuilder('required')
      .innerJoin(Skill, 'skill', 'skill.id = required.skillId')
      .where('required.jobId = :jobId', { jobId })
      .select(['skill.id AS id', 'skill.name AS name', 'skill.category AS category'])
      .orderBy('skill.name', 'ASC')
      .getRawMany();
    return rows;
  }

  private groupJobs(rows: Array<Record<string, any>>) {
    const grouped = new Map<string, Record<string, any>>();
    for (const row of rows) {
      if (!grouped.has(row.id)) grouped.set(row.id, { id: row.id, title: row.title, description: row.description, location: row.location, employmentType: row.employmentType, workMode: row.workMode, status: row.status, deadline: row.deadline, postedAt: row.postedAt, createdAt: row.createdAt, requiredSkills: [] });
      if (row.skillId) grouped.get(row.id)!.requiredSkills.push({ id: row.skillId, name: row.skillName });
    }
    return [...grouped.values()];
  }
}
