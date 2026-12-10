import { readAccessToken } from '../../../services/session';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/$/, '');

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body) headers.set('Content-Type', 'application/json');
  const token = readAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const payload = await response.json() as { message?: string | string[] };
      if (payload.message) message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    } catch { }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export interface RecruiterUser { id: string; email: string | null; fullName: string | null; role: string }
export interface Company { id: string; name: string; description: string | null; website: string | null; industry: string | null; location: string | null; membershipRole: string; jobCount?: number; publishedCount?: number; applicationCount?: number }
export interface Skill { id: string; name: string; category: string | null }
export interface Job { id: string; title: string; description: string; location: string; employmentType: string; workMode: string; status: 'DRAFT' | 'PUBLISHED' | 'CLOSED'; deadline: string | null; postedAt: string | null; requiredSkills: Skill[] }
export interface Application { id: string; status: string; submittedAt: string; updatedAt: string; jobId: string; jobTitle: string; candidateProfileId: string; candidateTitle: string | null; candidateLocation: string | null; candidateSummary: string | null; candidateName: string | null; history: Array<{ id: string; previousStatus: string | null; newStatus: string; note: string | null; createdAt: string }>; skillMatch?: { method: 'weighted-cosine'; score: number; matchedSkills: string[]; missingSkills: string[]; candidateSkillCount: number; requiredSkillCount: number } | null }
export interface InterviewerOption { id: string; fullName: string | null }
export interface InterviewEvaluation { id: string; interviewerId: string; interviewerName: string | null; overallScore: number; feedback: string; submittedAt: string }
export interface CompanyInterview {
  id: string; applicationId: string; startsAt: string; durationMinutes: number; interviewType: 'VIDEO' | 'PHONE' | 'ONSITE';
  location: string | null; meetingUrl: string | null; status: 'SCHEDULED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';
  jobTitle: string; companyName: string; candidateName: string | null;
  interviewers: InterviewerOption[]; evaluations: InterviewEvaluation[];
  candidateAvailability: 'PENDING' | 'ATTENDING' | 'DECLINED'; candidateResponseReason: string | null; candidateResponseMessage: string | null;
  attendanceOutcome: 'PENDING' | 'ATTENDED' | 'NO_SHOW'; cancellationReason: string | null;
}

export const recruiterApi = {
  login: (email: string, password: string) => request<{ accessToken: string; user: RecruiterUser }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request<{ user: RecruiterUser }>('/auth/me'),
  dashboard: () => request<{ companies: Company[]; totals: { companies: number; jobs: number; publishedJobs: number; applications: number } }>('/recruiter/me/dashboard'),
  createCompany: (data: Pick<Company, 'name'> & Partial<Pick<Company, 'description' | 'website' | 'industry' | 'location'>>) => request<Company>('/recruiter/companies', { method: 'POST', body: JSON.stringify(data) }),
  company: (id: string) => request<Company>(`/recruiter/companies/${id}`),
  updateCompany: (id: string, data: Partial<Company>) => request<Company>(`/recruiter/companies/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  skills: () => request<Skill[]>('/recruiter/skills'),
  jobs: (companyId: string) => request<Job[]>(`/recruiter/companies/${companyId}/jobs`),
  createJob: (companyId: string, data: object) => request<Job>(`/recruiter/companies/${companyId}/jobs`, { method: 'POST', body: JSON.stringify(data) }),
  updateJob: (companyId: string, jobId: string, data: object) => request<Job>(`/recruiter/companies/${companyId}/jobs/${jobId}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteJob: (companyId: string, jobId: string) => request<{ deleted: boolean }>(`/recruiter/companies/${companyId}/jobs/${jobId}`, { method: 'DELETE' }),
  applications: (companyId: string, jobId?: string) => request<Application[]>(`/recruiter/companies/${companyId}/applications${jobId ? `?jobId=${jobId}` : ''}`),
  updateStage: (companyId: string, applicationId: string, status: string, note?: string) => request<Application>(`/recruiter/companies/${companyId}/applications/${applicationId}/stage`, { method: 'PATCH', body: JSON.stringify({ status, note }) }),
  interviewers: () => request<InterviewerOption[]>('/recruiter/interviewers'),
  interviews: (companyId: string) => request<CompanyInterview[]>(`/recruiter/companies/${companyId}/interviews`),
  scheduleInterview: (companyId: string, applicationId: string, data: object) => request<CompanyInterview>(`/recruiter/companies/${companyId}/applications/${applicationId}/interviews`, { method: 'POST', body: JSON.stringify(data) }),
  updateInterview: (companyId: string, interviewId: string, data: object) => request<CompanyInterview>(`/recruiter/companies/${companyId}/interviews/${interviewId}`, { method: 'PATCH', body: JSON.stringify(data) }),
};
