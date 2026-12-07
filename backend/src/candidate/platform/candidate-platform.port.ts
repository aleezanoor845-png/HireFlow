export const CANDIDATE_PLATFORM = Symbol('CANDIDATE_PLATFORM');
export const SKILL_CATALOG = Symbol('SKILL_CATALOG');

export type EmploymentType = 'Full-time' | 'Part-time' | 'Contract' | 'Internship';
export type CandidateJob = {
  id: string; title: string; companyName: string; location: string; employmentType: EmploymentType;
  workMode: 'Remote' | 'Hybrid' | 'On-site'; description: string; requiredSkills: string[];
  postedAt: string; deadline: string | null; status: 'published' | 'closed';
};
export type ApplicationStage = { id: string; stage: string; note: string | null; changedAt: string };
export type CandidateApplication = {
  id: string; jobId: string; jobTitle: string; companyName: string; status: string;
  submittedAt: string; history: ApplicationStage[];
};
export type CandidateInterviewSummary = {
  id: string; applicationId: string; jobTitle: string; companyName: string;
  startsAt: string; durationMinutes: number; interviewType: string; status: string;
  location: string | null; meetingUrl: string | null; interviewers: string[];
  candidateAvailability: 'PENDING' | 'ATTENDING' | 'DECLINED'; candidateResponseReason: string | null;
  candidateResponseMessage: string | null; attendanceOutcome: 'PENDING' | 'ATTENDED' | 'NO_SHOW'; cancellationReason: string | null;
};
export type JobSearch = {
  search?: string; location?: string; employmentType?: EmploymentType;
  workMode?: CandidateJob['workMode']; page: number; limit: number; sort: 'newest' | 'deadline';
};

export abstract class CandidatePlatformPort {
  abstract searchJobs(query: JobSearch): Promise<{ items: CandidateJob[]; total: number }>;
  abstract getJob(jobId: string): Promise<CandidateJob | null>;
  abstract listApplications(userId: string): Promise<CandidateApplication[]>;
  abstract getApplication(userId: string, applicationId: string): Promise<CandidateApplication | null>;
  abstract submitApplication(userId: string, job: CandidateJob): Promise<CandidateApplication>;
  abstract listInterviews(userId: string): Promise<CandidateInterviewSummary[]>;
  abstract listActivity(userId: string): Promise<Array<{ id: string; label: string; occurredAt: string }>>;
}

export type SkillCatalogItem = { id: string; name: string; category: string };
export abstract class SkillCatalogPort {
  abstract listSkills(): Promise<SkillCatalogItem[]>;
  abstract getSkill(skillId: string): Promise<SkillCatalogItem | null>;
}
