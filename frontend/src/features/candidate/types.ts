export type CandidateProfile = {
  id: string;
  currentTitle: string | null;
  location: string | null;
  phoneNumber: string | null;
  professionalSummary: string | null;
  yearsExperience: number | null;
  linkedinUrl: string | null;
  portfolioUrl: string | null;
  cv: { originalName: string; mimeType: string; sizeBytes: number; uploadedAt: string } | null;
  completion: number;
  completionMilestones: Array<{ key: string; label: string; target: string; complete: boolean }>;
};
export type CandidateProfileUpdate = Pick<CandidateProfile,
  'currentTitle' | 'location' | 'phoneNumber' | 'professionalSummary' | 'yearsExperience' | 'linkedinUrl' | 'portfolioUrl'>;
export type Skill = { id: string; name: string; category: string };
export type Job = {
  id: string; title: string; companyName: string; location: string; employmentType: string;
  workMode: string; description: string; requiredSkills: string[]; postedAt: string; deadline: string | null;
};
export type ApplicationHistory = { id: string; stage: string; note: string | null; changedAt: string };
export type CandidateApplication = {
  id: string; jobId: string; jobTitle: string; companyName: string; status: string;
  submittedAt: string; history: ApplicationHistory[];
};
export type CandidateInterview = {
  id: string; applicationId: string; jobTitle: string; companyName: string;
  startsAt: string; durationMinutes: number; interviewType: string; status: string;
  location: string | null; meetingUrl: string | null; interviewers: string[];
  candidateAvailability: 'PENDING' | 'ATTENDING' | 'DECLINED'; candidateResponseReason: string | null;
  candidateResponseMessage: string | null; attendanceOutcome: 'PENDING' | 'ATTENDED' | 'NO_SHOW'; cancellationReason: string | null;
};
export type DashboardData = {
  candidateName: string | null;
  profileCompletion: number;
  stats: { totalApplications: number; interviews: number; inProgress: number };
  currentApplication: CandidateApplication | null;
  recentActivity: Array<{ id: string; label: string; occurredAt: string }>;
  upcomingInterviews: CandidateInterview[];
  interviewsAvailable: boolean;
  skillCount: number;
  monthlyApplications: Array<{ month: string; count: number }>;
  developmentData: boolean;
};
