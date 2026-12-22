import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { CandidateProfile } from '../entities/candidate-profile.entity';
import { Job } from '../../recruiter/entities/job.entity';
import { Company } from '../../recruiter/entities/company.entity';
import { Skill } from '../../recruiter/entities/skill.entity';
import { JobRequiredSkill } from '../../recruiter/entities/job-required-skill.entity';
import { Application, type ApplicationStatus } from '../../recruiter/entities/application.entity';
import { ApplicationStageHistory } from '../../recruiter/entities/application-stage-history.entity';
import { Interview } from '../../interviews/entities/interview.entity';
import { InterviewAssignment } from '../../interviews/entities/interview-assignment.entity';
import { User } from '../../users/entities/user.entity';
import type { CandidateApplication, CandidateInterviewSummary, CandidateJob, JobSearch, SkillCatalogItem } from './candidate-platform.port';
import { CandidatePlatformPort, SkillCatalogPort } from './candidate-platform.port';

const statusLabel: Record<ApplicationStatus, string> = {
  APPLIED: 'Applied', UNDER_REVIEW: 'Under Review', SHORTLISTED: 'Shortlisted', INTERVIEW_SCHEDULED: 'Interview Scheduled',
  OFFERED: 'Offer', HIRED: 'Hired', REJECTED: 'Rejected', WITHDRAWN: 'Withdrawn',
};
const employmentLabel: Record<string, CandidateJob['employmentType']> = { FULL_TIME: 'Full-time', PART_TIME: 'Part-time', CONTRACT: 'Contract', INTERNSHIP: 'Internship' };
const modeLabel: Record<string, CandidateJob['workMode']> = { REMOTE: 'Remote', HYBRID: 'Hybrid', ON_SITE: 'On-site' };

@Injectable()
export class CandidateDatabasePlatform extends CandidatePlatformPort {
  constructor(
    @InjectRepository(CandidateProfile) private readonly profiles: Repository<CandidateProfile>,
    @InjectRepository(Job) private readonly jobs: Repository<Job>,
    @InjectRepository(Skill) private readonly skills: Repository<Skill>,
    @InjectRepository(JobRequiredSkill) private readonly jobSkills: Repository<JobRequiredSkill>,
    @InjectRepository(Application) private readonly applications: Repository<Application>,
    @InjectRepository(ApplicationStageHistory) private readonly history: Repository<ApplicationStageHistory>,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) { super(); }

  async searchJobs(query: JobSearch) {
    const builder = this.jobs.createQueryBuilder('job')
      .innerJoin(Company, 'company', 'company.id = job.companyId')
      .where("job.status = 'PUBLISHED'")
      .andWhere('(job.deadline IS NULL OR job.deadline >= :now)', { now: new Date() });
    if (query.search?.trim()) builder.andWhere(`(
      LOWER(job.title) LIKE :search OR LOWER(company.name) LIKE :search OR LOWER(job.location) LIKE :search OR EXISTS (
        SELECT 1 FROM job_required_skills search_required
        INNER JOIN skills search_skill ON search_skill.id = search_required.skill_id
        WHERE search_required.job_id = job.id AND LOWER(search_skill.name) LIKE :search
      )
    )`, { search: `%${query.search.trim().toLowerCase()}%` });
    if (query.location) builder.andWhere('LOWER(job.location) LIKE :location', { location: `%${query.location.toLowerCase()}%` });
    const employment = query.employmentType ? Object.entries(employmentLabel).find(([, label]) => label === query.employmentType)?.[0] : undefined;
    const workMode = query.workMode ? Object.entries(modeLabel).find(([, label]) => label === query.workMode)?.[0] : undefined;
    if (employment) builder.andWhere('job.employmentType = :employment', { employment });
    if (workMode) builder.andWhere('job.workMode = :workMode', { workMode });
    const total = await builder.clone().getCount();
    if (query.sort === 'deadline') builder.orderBy('job.deadline', 'ASC', 'NULLS LAST').addOrderBy('job.postedAt', 'DESC');
    else builder.orderBy('job.postedAt', 'DESC');
    const pageIds = (await builder.clone().select('job.id', 'id').offset((query.page - 1) * query.limit).limit(query.limit).getRawMany()).map((row) => row.id);
    if (!pageIds.length) return { items: [], total };
    const rows = await this.jobs.createQueryBuilder('job')
      .innerJoin(Company, 'company', 'company.id = job.companyId')
      .leftJoin(JobRequiredSkill, 'required', 'required.jobId = job.id')
      .leftJoin(Skill, 'skill', 'skill.id = required.skillId')
      .where('job.id IN (:...pageIds)', { pageIds })
      .select(['job.id AS id', 'job.title AS title', 'company.name AS "companyName"', 'job.location AS location', 'job.employmentType AS "employmentTypeCode"', 'job.workMode AS "workModeCode"', 'job.description AS description', 'job.postedAt AS "postedAt"', 'job.deadline AS deadline', 'skill.name AS "skillName"'])
      .orderBy('job.postedAt', 'DESC')
      .getRawMany();
    const grouped = this.groupJobs(rows);
    grouped.sort((a, b) => pageIds.indexOf(a.id) - pageIds.indexOf(b.id));
    return { items: grouped, total };
  }

  async getJob(jobId: string) {
    const row = await this.jobs.createQueryBuilder('job')
      .innerJoin(Company, 'company', 'company.id = job.companyId')
      .leftJoin(JobRequiredSkill, 'required', 'required.jobId = job.id')
      .leftJoin(Skill, 'skill', 'skill.id = required.skillId')
      .where("job.status = 'PUBLISHED'")
      .andWhere('(job.deadline IS NULL OR job.deadline >= :now)', { now: new Date() })
      .andWhere('job.id = :jobId', { jobId })
      .select(['job.id AS id', 'job.title AS title', 'company.name AS "companyName"', 'job.location AS location', 'job.employmentType AS "employmentTypeCode"', 'job.workMode AS "workModeCode"', 'job.description AS description', 'job.postedAt AS "postedAt"', 'job.deadline AS deadline', 'skill.name AS "skillName"'])
      .getRawMany();
    return this.groupJobs(row)[0] ?? null;
  }

  async listApplications(userId: string) {
    const profile = await this.profiles.findOneBy({ userId });
    if (!profile) return [];
    const rows = await this.applications.createQueryBuilder('application')
      .innerJoin(Job, 'job', 'job.id = application.jobId')
      .innerJoin(Company, 'company', 'company.id = job.companyId')
      .where('application.candidateProfileId = :profileId', { profileId: profile.id })
      .select(['application.id AS id', 'application.jobId AS "jobId"', 'application.status AS status', 'application.submittedAt AS "submittedAt"', 'job.title AS "jobTitle"', 'company.name AS "companyName"'])
      .orderBy('application.submittedAt', 'DESC')
      .getRawMany();
    const ids = rows.map((row) => row.id);
    const history = ids.length ? await this.history.find({ where: { applicationId: In(ids) }, order: { createdAt: 'ASC' } }) : [];
    return rows.map((row) => this.mapApplication(row, history.filter((item) => item.applicationId === row.id)));
  }

  async getApplication(userId: string, applicationId: string) {
    const profile = await this.profiles.findOneBy({ userId });
    if (!profile) return null;
    const row = await this.applications.createQueryBuilder('application')
      .innerJoin(Job, 'job', 'job.id = application.jobId')
      .innerJoin(Company, 'company', 'company.id = job.companyId')
      .where('application.id = :applicationId AND application.candidateProfileId = :profileId', { applicationId, profileId: profile.id })
      .select(['application.id AS id', 'application.jobId AS "jobId"', 'application.status AS status', 'application.submittedAt AS "submittedAt"', 'job.title AS "jobTitle"', 'company.name AS "companyName"'])
      .getRawOne();
    if (!row) return null;
    const events = await this.history.find({ where: { applicationId }, order: { createdAt: 'ASC' } });
    return this.mapApplication(row, events);
  }

  async submitApplication(userId: string, job: CandidateJob) {
    try {
      const application = await this.dataSource.transaction(async (manager) => {
        const availableJob = await manager.getRepository(Job).createQueryBuilder('job')
          .where("job.id = :jobId AND job.status = 'PUBLISHED'", { jobId: job.id })
          .andWhere('(job.deadline IS NULL OR job.deadline >= :now)', { now: new Date() })
          .setLock('pessimistic_write')
          .getOne();
        if (!availableJob) throw new NotFoundException('This vacancy is no longer available.');

        const profile = await manager.getRepository(CandidateProfile).findOneBy({ userId });
        if (!profile) throw new NotFoundException('Create your candidate profile before applying.');

        const applications = manager.getRepository(Application);
        const created = await applications.save(applications.create({ candidateProfileId: profile.id, jobId: job.id, status: 'APPLIED' }));
        await manager.getRepository(ApplicationStageHistory).save({ applicationId: created.id, changedByUserId: userId, previousStatus: null, newStatus: 'APPLIED', note: null });
        await manager.query(`INSERT INTO notifications (recipient_user_id, category, notification_type, title, description, reference_type, reference_id, dedupe_key)
          SELECT membership.user_id, 'APPLICATION', 'APPLICATION_RECEIVED', 'New job application', 'A candidate applied to one of your company roles.', 'APPLICATION', $1::uuid, 'application-received:' || ($1::uuid)::text || ':' || membership.user_id::text
          FROM jobs job JOIN company_memberships membership ON membership.company_id = job.company_id
          JOIN users recruiter ON recruiter.id = membership.user_id AND recruiter.role = 'RECRUITER' AND recruiter.status = 'ACTIVE'
          WHERE job.id = $2 ON CONFLICT DO NOTHING`, [created.id, job.id]);
        return created;
      });
      return this.mapApplication({ ...application, jobId: job.id, jobTitle: job.title, companyName: job.companyName }, [{ id: '', previousStatus: null, newStatus: 'APPLIED', note: null, createdAt: application.submittedAt }]);
    } catch (error) {
      const dbError = error as { code?: string; driverError?: { code?: string; constraint?: string }; constraint?: string };
      const code = dbError.driverError?.code ?? dbError.code;
      const constraint = dbError.driverError?.constraint ?? dbError.constraint;
      if (code === '23505' && constraint === 'applications_candidate_job_unique') {
        throw new ConflictException('You have already applied to this vacancy.');
      }
      throw error;
    }
  }

  async listInterviews(userId: string) {
    const profile = await this.profiles.findOneBy({ userId });
    if (!profile) return [];
    const rows = await this.dataSource.getRepository(Interview).createQueryBuilder('interview')
      .innerJoin(Application, 'application', 'application.id = interview.applicationId')
      .innerJoin(Job, 'job', 'job.id = application.jobId')
      .innerJoin(Company, 'company', 'company.id = job.companyId')
      .leftJoin(InterviewAssignment, 'assignment', 'assignment.interviewId = interview.id')
      .leftJoin(User, 'interviewer', 'interviewer.id = assignment.interviewerUserId')
      .where('application.candidateProfileId = :profileId', { profileId: profile.id })
      .select([
        'interview.id AS id', 'interview.applicationId AS "applicationId"', 'interview.startsAt AS "startsAt"',
        'interview.durationMinutes AS "durationMinutes"', 'interview.interviewType AS "interviewType"',
        'interview.status AS status', 'interview.location AS location', 'interview.meetingUrl AS "meetingUrl"',
        'interview.candidateAvailability AS "candidateAvailability"', 'interview.candidateResponseReason AS "candidateResponseReason"',
        'interview.candidateResponseMessage AS "candidateResponseMessage"', 'interview.attendanceOutcome AS "attendanceOutcome"',
        'interview.cancellationReason AS "cancellationReason"',
        'interviewer.fullName AS "interviewerName"',
        'job.title AS "jobTitle"', 'company.name AS "companyName"',
      ])
      .orderBy('interview.startsAt', 'ASC')
      .getRawMany();
    const typeLabels: Record<string, string> = { VIDEO: 'Video interview', PHONE: 'Phone interview', ONSITE: 'On-site interview' };
    const statusLabels: Record<string, string> = { SCHEDULED: 'Scheduled', CANCELLED: 'Cancelled', COMPLETED: 'Completed', NO_SHOW: 'No show' };
    const grouped = new Map<string, CandidateInterviewSummary>();
    for (const row of rows) {
      const existing = grouped.get(row.id);
      if (existing) {
        if (row.interviewerName && !existing.interviewers.includes(row.interviewerName)) existing.interviewers.push(row.interviewerName);
        continue;
      }
      grouped.set(row.id, {
        id: row.id, applicationId: row.applicationId, jobTitle: row.jobTitle, companyName: row.companyName,
        startsAt: new Date(row.startsAt).toISOString(), durationMinutes: Number(row.durationMinutes),
        interviewType: typeLabels[row.interviewType] ?? row.interviewType,
        status: statusLabels[row.status] ?? row.status, location: row.location ?? null, meetingUrl: row.meetingUrl ?? null,
        interviewers: row.interviewerName ? [row.interviewerName] : [],
        candidateAvailability: row.candidateAvailability ?? 'PENDING', candidateResponseReason: row.candidateResponseReason ?? null,
        candidateResponseMessage: row.candidateResponseMessage ?? null, attendanceOutcome: row.attendanceOutcome ?? 'PENDING', cancellationReason: row.cancellationReason ?? null,
      });
    }
    return [...grouped.values()];
  }

  async listActivity(userId: string) {
    const applications = await this.listApplications(userId);
    return applications.flatMap((application) => application.history.map((event) => ({ id: event.id, label: `${event.stage} · ${application.jobTitle}`, occurredAt: event.changedAt })))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, 5);
  }

  private groupJobs(rows: Array<Record<string, any>>): CandidateJob[] {
    const grouped = new Map<string, CandidateJob>();
    for (const row of rows) {
      if (!grouped.has(row.id)) grouped.set(row.id, {
        id: row.id, title: row.title, companyName: row.companyName, location: row.location,
        employmentType: employmentLabel[row.employmentTypeCode], workMode: modeLabel[row.workModeCode], description: row.description,
        requiredSkills: [], postedAt: new Date(row.postedAt).toISOString(), deadline: row.deadline ? new Date(row.deadline).toISOString() : '', status: 'published',
      });
      if (row.skillName && !grouped.get(row.id)!.requiredSkills.includes(row.skillName)) grouped.get(row.id)!.requiredSkills.push(row.skillName);
    }
    return [...grouped.values()];
  }

  private mapApplication(row: Record<string, any>, events: Array<Pick<ApplicationStageHistory, 'id' | 'previousStatus' | 'newStatus' | 'note' | 'createdAt'>>) : CandidateApplication {
    return {
      id: row.id, jobId: row.jobId, jobTitle: row.jobTitle, companyName: row.companyName, status: statusLabel[row.status as ApplicationStatus] ?? row.status,
      submittedAt: new Date(row.submittedAt).toISOString(), history: events.map((event) => ({
        id: event.id, stage: statusLabel[event.newStatus] ?? event.newStatus, note: event.note, changedAt: new Date(event.createdAt).toISOString(),
      })),
    };
  }
}

@Injectable()
export class CandidateDatabaseSkillCatalog extends SkillCatalogPort {
  constructor(@InjectRepository(Skill) private readonly skills: Repository<Skill>) { super(); }
  async listSkills(): Promise<SkillCatalogItem[]> {
    const rows = await this.skills.find({ order: { name: 'ASC' } });
    return rows.map((item) => ({ id: item.id, name: item.name, category: item.category ?? 'Other' }));
  }
  async getSkill(skillId: string): Promise<SkillCatalogItem | null> {
    const item = await this.skills.findOneBy({ id: skillId });
    return item ? { id: item.id, name: item.name, category: item.category ?? 'Other' } : null;
  }
}
