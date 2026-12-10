import { ConflictException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { ApplicationStage, CandidateApplication, CandidateInterviewSummary, CandidateJob, CandidatePlatformPort, JobSearch } from './candidate-platform.port';

const JOBS: CandidateJob[] = [
  { id: 'job-frontend-01', title: 'Frontend Engineer', companyName: 'Northstar Labs', location: 'Islamabad, Pakistan', employmentType: 'Full-time', workMode: 'Hybrid', description: 'Help shape accessible, fast product experiences with a small product team. Work closely with design and backend engineers to turn clear ideas into reliable interfaces.', requiredSkills: ['React', 'TypeScript', 'Accessibility', 'CSS'], postedAt: '2026-11-25T10:00:00.000Z', deadline: '2026-12-20T23:59:00.000Z', status: 'published' },
  { id: 'job-product-02', title: 'Product Designer', companyName: 'Seaglass Studio', location: 'Remote · Pakistan', employmentType: 'Full-time', workMode: 'Remote', description: 'Design thoughtful workflows from early research through detailed interface work. Partner with engineers to build and refine a cohesive design system.', requiredSkills: ['Figma', 'User research', 'Accessibility'], postedAt: '2026-11-24T10:00:00.000Z', deadline: '2026-12-18T23:59:00.000Z', status: 'published' },
  { id: 'job-ux-03', title: 'UX Designer', companyName: 'Harbor & Pine', location: 'Lahore, Pakistan', employmentType: 'Contract', workMode: 'Hybrid', description: 'Improve candidate and customer journeys through research, prototyping and collaboration with a multidisciplinary team.', requiredSkills: ['Figma', 'User research', 'CSS'], postedAt: '2026-11-20T10:00:00.000Z', deadline: '2026-12-15T23:59:00.000Z', status: 'published' },
  { id: 'job-api-04', title: 'Associate API Developer', companyName: 'Blue Current', location: 'Karachi, Pakistan', employmentType: 'Full-time', workMode: 'On-site', description: 'Build dependable REST APIs and data integrations. Work with a supportive engineering team and contribute to service quality.', requiredSkills: ['Node.js', 'PostgreSQL', 'REST APIs', 'Git'], postedAt: '2026-11-18T10:00:00.000Z', deadline: '2026-12-22T23:59:00.000Z', status: 'published' },
];
const stage = (id: string, value: string, days: number, note: string | null = null): ApplicationStage => ({ id, stage: value, note, changedAt: new Date(Date.now() - days * 86400000).toISOString() });

@Injectable()
export class CandidateDemoPlatform extends CandidatePlatformPort {
  private readonly applications = new Map<string, CandidateApplication[]>();
  constructor(private readonly config: ConfigService) {
    super();
    const demoUser = config.get('CANDIDATE_DEV_USER_ID', '3f11df2a-1a30-4d87-8b44-451f8d066001');
    this.applications.set(demoUser, [
      { id: 'app-demo-001', jobId: JOBS[0].id, jobTitle: JOBS[0].title, companyName: JOBS[0].companyName, status: 'Under Review', submittedAt: new Date(Date.now() - 5 * 86400000).toISOString(), history: [stage('h-1', 'Applied', 5), stage('h-2', 'Under Review', 2, 'Your profile is being reviewed by the hiring team.')] },
      { id: 'app-demo-002', jobId: JOBS[1].id, jobTitle: JOBS[1].title, companyName: JOBS[1].companyName, status: 'Interview Scheduled', submittedAt: new Date(Date.now() - 12 * 86400000).toISOString(), history: [stage('h-3', 'Applied', 12), stage('h-4', 'Shortlisted', 7), stage('h-5', 'Interview Scheduled', 3)] },
      { id: 'app-demo-003', jobId: JOBS[2].id, jobTitle: JOBS[2].title, companyName: JOBS[2].companyName, status: 'Applied', submittedAt: new Date(Date.now() - 1 * 86400000).toISOString(), history: [stage('h-6', 'Applied', 1)] },
    ]);
  }

  private assertEnabled() {
    if (this.config.get('CANDIDATE_DEMO_ADAPTERS') !== 'true') throw new ServiceUnavailableException('Job and application services are waiting for the shared platform API contract.');
  }
  async searchJobs(query: JobSearch) {
    this.assertEnabled();
    const search = query.search?.trim().toLowerCase();
    const jobs = JOBS.filter((job) => job.status === 'published')
      .filter((job) => !search || [job.title, job.companyName, job.location, ...job.requiredSkills].some((v) => v.toLowerCase().includes(search)))
      .filter((job) => !query.location || job.location.toLowerCase().includes(query.location.toLowerCase()))
      .filter((job) => !query.employmentType || job.employmentType === query.employmentType)
      .filter((job) => !query.workMode || job.workMode === query.workMode)
      .sort((a, b) => query.sort === 'deadline' ? (a.deadline ?? '').localeCompare(b.deadline ?? '') : b.postedAt.localeCompare(a.postedAt));
    const start = (query.page - 1) * query.limit;
    return { items: jobs.slice(start, start + query.limit), total: jobs.length };
  }
  async getJob(jobId: string) { this.assertEnabled(); return JOBS.find((job) => job.id === jobId && job.status === 'published') ?? null; }
  async listApplications(userId: string) { this.assertEnabled(); return this.applications.get(userId) ?? []; }
  async getApplication(userId: string, id: string) { this.assertEnabled(); return (this.applications.get(userId) ?? []).find((app) => app.id === id) ?? null; }
  async submitApplication(userId: string, job: CandidateJob) {
    this.assertEnabled();
    const apps = this.applications.get(userId) ?? [];
    if (apps.some((app) => app.jobId === job.id)) throw new ConflictException('You have already applied to this vacancy.');
    const app: CandidateApplication = { id: `app-${randomUUID()}`, jobId: job.id, jobTitle: job.title, companyName: job.companyName, status: 'Applied', submittedAt: new Date().toISOString(), history: [stage(`history-${randomUUID()}`, 'Applied', 0)] };
    apps.unshift(app); this.applications.set(userId, apps); return app;
  }
  async listInterviews(userId: string): Promise<CandidateInterviewSummary[]> {
    this.assertEnabled();
    const app = (this.applications.get(userId) ?? []).find((item) => item.status === 'Interview Scheduled');
    return app ? [{ id: 'interview-demo-01', applicationId: app.id, jobTitle: app.jobTitle, companyName: app.companyName, startsAt: new Date(Date.now() + 4 * 86400000).toISOString(), durationMinutes: 30, interviewType: 'Video interview', status: 'Scheduled', location: null, meetingUrl: null, interviewers: [], candidateAvailability: 'PENDING', candidateResponseReason: null, candidateResponseMessage: null, attendanceOutcome: 'PENDING', cancellationReason: null }] : [];
  }
  async listActivity(userId: string) {
    this.assertEnabled();
    return (this.applications.get(userId) ?? [])
      .flatMap((app) => app.history.map((item) => ({ id: item.id, label: `${item.stage} · ${app.jobTitle}`, occurredAt: item.changedAt })))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, 5);
  }
}
