import { readAccessToken } from '../../../services/session';
import { apiRequestTimeoutMs, DEFAULT_CV_ANALYSIS_TIMEOUT_MS, fetchWithTimeout } from '../../../services/http';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/$/, '');
const API_TIMEOUT_MS = apiRequestTimeoutMs(import.meta.env.VITE_API_TIMEOUT_MS);
const CV_ANALYSIS_TIMEOUT_MS = apiRequestTimeoutMs(import.meta.env.VITE_CV_ANALYSIS_TIMEOUT_MS, DEFAULT_CV_ANALYSIS_TIMEOUT_MS);

async function request<T>(path: string, options: RequestInit = {}, timeoutMs = API_TIMEOUT_MS): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body) headers.set('Content-Type', 'application/json');
  const token = readAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetchWithTimeout(`${API_BASE}${path}`, { ...options, headers }, timeoutMs);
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
export interface RecentApplication { id: string; status: string; submittedAt: string; candidateName: string | null; jobTitle: string; companyName: string }
export interface ActiveJobSummary { id: string; title: string; location: string; workMode: string; companyId: string; companyName: string; applicationCount: number }
export interface UpcomingInterviewSummary { id: string; companyId: string; startsAt: string; durationMinutes: number; candidateName: string | null; jobTitle: string; companyName: string }
export interface CvSkillAnalysis { originalName: string; confirmedSkills: string[]; skillsFound: Array<{ name: string; canonicalName: string; catalogId: string | null; evidence: string; confidence: number; classification: 'EXPLICIT' | 'INFERRED' }>; experienceSummary: string; experienceSummaryEvidence: string; responsibilities: Array<{ text: string; evidence: string }>; matchingSkills: Array<{ name: string; evidence: string; confidence: number }>; missingRequirements: string[]; additionalSkills: Array<{ name: string; evidence: string; confidence: number; classification: 'EXPLICIT' | 'INFERRED' }>; match: Application['skillMatch']; extractionMethod: string }
export interface JobSkillRequirement { skillId?: string; name?: string; weight: number }
export interface JobSkillSuggestion { name: string; canonicalName: string; evidence: string; weight: 1 | 2 | 3; skillId: string | null }
export interface JobSkillSuggestions { requiredSkills: JobSkillSuggestion[]; optionalSkills: JobSkillSuggestion[]; responsibilities: string[] }
export interface Skill { id: string; name: string; category: string | null }
export interface Job { id: string; title: string; description: string; location: string; employmentType: string; workMode: string; status: 'DRAFT' | 'PUBLISHED' | 'CLOSED'; deadline: string | null; postedAt: string | null; requiredSkills: Array<Skill & { weight?: number }> }
export interface Application { id: string; status: string; submittedAt: string; updatedAt: string; jobId: string; jobTitle: string; candidateProfileId: string; candidateTitle: string | null; candidateLocation: string | null; candidateSummary: string | null; candidateName: string | null; history: Array<{ id: string; previousStatus: string | null; newStatus: string; note: string | null; createdAt: string }>; skillMatch?: { method: 'weighted-cosine'; score: number; matchedSkills: string[]; missingSkills: string[]; candidateSkillCount: number; requiredSkillCount: number } | null }
export interface InterviewerOption { id: string; fullName: string | null }
export interface InterviewEvaluation { id: string; interviewerId: string; interviewerName: string | null; overallScore: number; feedback: string; submittedAt: string; criterionRatings?: Array<{ criterion: string; rating: number; feedback?: string }>; strengths?: string; concerns?: string; recommendation?: 'STRONG_HIRE' | 'HIRE' | 'HOLD' | 'NO_HIRE' }
export interface InterviewKit { id: string; name: string; roundLabel: string; questions: Array<{ text: string; category?: string; guidance?: string }>; criteria: Array<{ name: string; required: boolean }>; active: boolean }
export interface InterviewQuestionTemplate { id: string; questionText: string; category: string | null; evaluationGuidance: string | null; active: boolean }
export interface RecruiterOffer { id: string; applicationId: string; candidateName: string; jobTitle: string; status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'WITHDRAWN'; offerDate: string; expiresAt: string | null; respondedAt: string | null; compensationDetails: string | null; history: Array<{ status: string; previousStatus: string | null; changedBy: string; note: string | null; createdAt: string }> }
export interface CompanyInterview {
  id: string; applicationId: string; startsAt: string; durationMinutes: number; interviewType: 'VIDEO' | 'PHONE' | 'ONSITE';
  location: string | null; meetingUrl: string | null; status: 'SCHEDULED' | 'CANCELLED' | 'COMPLETED' | 'NO_SHOW';
  jobTitle: string; companyName: string; candidateName: string | null;
  interviewers: InterviewerOption[]; evaluations: InterviewEvaluation[];
  interviewKitSnapshot: Pick<InterviewKit, 'name' | 'roundLabel' | 'questions' | 'criteria'> | null;
  candidateAvailability: 'PENDING' | 'ATTENDING' | 'DECLINED'; candidateResponseReason: string | null; candidateResponseMessage: string | null;
  attendanceOutcome: 'PENDING' | 'ATTENDED' | 'NO_SHOW'; cancellationReason: string | null;
}

export const recruiterApi = {
  login: (email: string, password: string) => request<{ accessToken: string; user: RecruiterUser }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request<{ user: RecruiterUser }>('/auth/me'),
  dashboard: () => request<{ companies: Company[]; recentApplications: RecentApplication[]; activeJobs: ActiveJobSummary[]; upcomingInterviews: UpcomingInterviewSummary[]; totals: { companies: number; jobs: number; publishedJobs: number; applications: number; awaitingReview: number; shortlisted: number; upcomingInterviews: number } }>('/recruiter/me/dashboard'),
  companies: () => request<Company[]>('/recruiter/me/companies'),
  createCompany: (data: Pick<Company, 'name'> & Partial<Pick<Company, 'description' | 'website' | 'industry' | 'location'>>) => request<Company>('/recruiter/companies', { method: 'POST', body: JSON.stringify(data) }),
  company: (id: string) => request<Company>(`/recruiter/companies/${id}`),
  updateCompany: (id: string, data: Partial<Company>) => request<Company>(`/recruiter/companies/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  skills: () => request<Skill[]>('/recruiter/skills'),
  suggestJobSkills: (companyId: string, title: string, description: string) => request<JobSkillSuggestions>(`/recruiter/companies/${companyId}/jobs/skill-suggestions`, { method: 'POST', body: JSON.stringify({ title, description }) }, CV_ANALYSIS_TIMEOUT_MS),
  jobs: (companyId: string, signal?: AbortSignal) => request<Job[]>(`/recruiter/companies/${companyId}/jobs`, { signal }),
  createJob: (companyId: string, data: object) => request<Job>(`/recruiter/companies/${companyId}/jobs`, { method: 'POST', body: JSON.stringify(data) }),
  updateJob: (companyId: string, jobId: string, data: object) => request<Job>(`/recruiter/companies/${companyId}/jobs/${jobId}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteJob: (companyId: string, jobId: string) => request<{ deleted: boolean }>(`/recruiter/companies/${companyId}/jobs/${jobId}`, { method: 'DELETE' }),
  applications: (companyId: string, jobId?: string, signal?: AbortSignal) => request<Application[]>(`/recruiter/companies/${companyId}/applications${jobId ? `?jobId=${jobId}` : ''}`, { signal }),
  analyzeApplicantCv: (companyId: string, applicationId: string, signal?: AbortSignal) => request<CvSkillAnalysis>(`/recruiter/companies/${companyId}/applications/${applicationId}/cv/skills`, { signal }, CV_ANALYSIS_TIMEOUT_MS),
  applicantCv: async (companyId: string, applicationId: string, signal?: AbortSignal) => {
    const headers = new Headers();
    const token = readAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const response = await fetchWithTimeout(`${API_BASE}/recruiter/companies/${companyId}/applications/${applicationId}/cv`, { headers, ...(signal && { signal }) }, API_TIMEOUT_MS);
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try { const payload = await response.json() as { message?: string | string[] }; if (payload.message) message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message; } catch { }
      throw new Error(message);
    }
    return response.blob();
  },
  updateStage: (companyId: string, applicationId: string, status: string, note?: string, offer?: { compensationDetails?: string; employmentType?: string; proposedStartDate?: string; expiresAt?: string; additionalDetails?: string }) => request<Application>(`/recruiter/companies/${companyId}/applications/${applicationId}/stage`, { method: 'PATCH', body: JSON.stringify({ status, note, ...offer }) }),
  offers: (companyId: string) => request<RecruiterOffer[]>(`/recruiter/companies/${companyId}/offers`),
  withdrawOffer: (companyId: string, offerId: string) => request<{ id: string; status: string }>(`/recruiter/companies/${companyId}/offers/${offerId}/withdraw`, { method: 'PATCH' }),
  interviewers: () => request<InterviewerOption[]>('/recruiter/interviewers'),
  interviews: (companyId: string, signal?: AbortSignal) => request<CompanyInterview[]>(`/recruiter/companies/${companyId}/interviews`, { signal }),
  interviewKits: (companyId: string) => request<InterviewKit[]>(`/recruiter/companies/${companyId}/interview-kits`),
  interviewQuestionTemplates: (companyId: string) => request<InterviewQuestionTemplate[]>(`/recruiter/companies/${companyId}/interview-question-templates`),
  updateInterviewQuestionTemplate: (companyId: string, templateId: string, data: object) => request<InterviewQuestionTemplate>(`/recruiter/companies/${companyId}/interview-question-templates/${templateId}`, { method: 'PATCH', body: JSON.stringify(data) }),
  saveInterviewKit: (companyId: string, data: object) => request<InterviewKit>(`/recruiter/companies/${companyId}/interview-kits`, { method: 'POST', body: JSON.stringify(data) }),
  scheduleInterview: (companyId: string, applicationId: string, data: object) => request<CompanyInterview>(`/recruiter/companies/${companyId}/applications/${applicationId}/interviews`, { method: 'POST', body: JSON.stringify(data) }),
  updateInterview: (companyId: string, interviewId: string, data: object) => request<CompanyInterview>(`/recruiter/companies/${companyId}/interviews/${interviewId}`, { method: 'PATCH', body: JSON.stringify(data) }),
};
