import { Inject, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { CandidateProfileService } from './services/candidate-profile.service';
import { CandidateSkillService } from './services/candidate-skill.service';
import { CandidatePlatformPort, CANDIDATE_PLATFORM, JobSearch } from './platform/candidate-platform.port';
import { UpdateCandidateProfileDto } from './dto/update-candidate-profile.dto';
import { ConfigService } from '@nestjs/config';

function isMissingInterviewTable(error: unknown) {
  const queryError = error as { code?: string; driverError?: { code?: string; message?: string } };
  const code = queryError.driverError?.code ?? queryError.code;
  const message = queryError.driverError?.message ?? (error instanceof Error ? error.message : '');
  return code === '42P01' && /relation ["'](?:interviews|interview_assignments|interview_evaluations)["'] does not exist/i.test(message);
}

@Injectable()
export class CandidateService {
  constructor(
    private readonly profiles: CandidateProfileService,
    private readonly skills: CandidateSkillService,
    @Inject(CANDIDATE_PLATFORM) private readonly platform: CandidatePlatformPort,
    private readonly config: ConfigService,
  ) {}

  getProfile(userId: string) { return this.profiles.getProfile(userId); }
  updateProfile(userId: string, dto: UpdateCandidateProfileDto) { return this.profiles.updateProfile(userId, dto); }
  listSkillCatalog() { return this.skills.listCatalog(); }
  listSkills(userId: string) { return this.skills.list(userId); }
  addSkill(userId: string, skillId: string) { return this.skills.add(userId, skillId); }
  removeSkill(userId: string, skillId: string) { return this.skills.remove(userId, skillId); }
  searchJobs(query: JobSearch) { return this.platform.searchJobs(query); }
  async getJob(jobId: string) {
    const job = await this.platform.getJob(jobId);
    if (!job) throw new NotFoundException('This vacancy is no longer available.');
    return job;
  }
  async apply(userId: string, jobId: string) {
    const job = await this.getJob(jobId);
    if (job.deadline && new Date(job.deadline).getTime() < Date.now()) throw new NotFoundException('Applications for this vacancy have closed.');
    await this.profiles.getProfile(userId);
    return this.platform.submitApplication(userId, job);
  }
  listApplications(userId: string) { return this.platform.listApplications(userId); }
  async getApplication(userId: string, applicationId: string) {
    const application = await this.platform.getApplication(userId, applicationId);
    if (!application) throw new NotFoundException('Application not found.');
    return application;
  }
  async getInterviews(userId: string) {
    try {
      return await this.platform.listInterviews(userId);
    } catch (error) {
      if (isMissingInterviewTable(error)) {
        throw new ServiceUnavailableException('Interview schedules are not available until interview database setup is complete.');
      }
      throw error;
    }
  }
  async getDashboard(userId: string, candidateName?: string) {
    const [profile, skills, applications, activity] = await Promise.all([
      this.profiles.getProfile(userId),
      this.skills.list(userId),
      this.platform.listApplications(userId),
      this.platform.listActivity(userId),
    ]);
    let interviewsAvailable = true;
    let interviews: Awaited<ReturnType<CandidatePlatformPort['listInterviews']>>;
    try {
      interviews = await this.platform.listInterviews(userId);
    } catch (error) {
      if (!isMissingInterviewTable(error)) throw error;
      interviewsAvailable = false;
      interviews = [];
    }
    const terminalStatuses = ['hired', 'rejected', 'withdrawn'];
    const activeApplications = applications.filter(
      (application) => !terminalStatuses.includes(application.status.toLowerCase()),
    );
    const lastUpdatedAt = (application: (typeof applications)[number]) =>
      new Date(application.history.at(-1)?.changedAt ?? application.submittedAt).getTime();
    const latestApplications = [...applications].sort((a, b) => lastUpdatedAt(b) - lastUpdatedAt(a));
    const currentApplication = [...activeApplications].sort((a, b) => lastUpdatedAt(b) - lastUpdatedAt(a))[0]
      ?? latestApplications[0]
      ?? null;
    const now = Date.now();
    const upcomingInterviews = interviews
      .filter((interview) => new Date(interview.startsAt).getTime() >= now
        && !['cancelled', 'canceled', 'completed', 'declined'].includes(interview.status.toLowerCase()))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));

    return {
      profileCompletion: profile.completion,
      candidateName: candidateName ?? null,
      stats: {
        totalApplications: applications.length,
        interviews: upcomingInterviews.length,
        inProgress: activeApplications.length,
      },
      currentApplication,
      recentActivity: activity,
      upcomingInterviews,
      interviewsAvailable,
      skillCount: skills.length,
      monthlyApplications: this.monthlyApplicationCounts(applications),
      developmentData: this.config.get('CANDIDATE_DEMO_ADAPTERS') === 'true',
    };
  }

  private monthlyApplicationCounts(applications: Awaited<ReturnType<CandidatePlatformPort['listApplications']>>) {
    const now = new Date();
    return Array.from({ length: 6 }, (_, index) => {
      const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (5 - index), 1));
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
      return {
        month: new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(date),
        count: applications.filter((application) => {
          const submitted = new Date(application.submittedAt);
          return `${submitted.getUTCFullYear()}-${String(submitted.getUTCMonth() + 1).padStart(2, '0')}` === key;
        }).length,
      };
    });
  }
}
