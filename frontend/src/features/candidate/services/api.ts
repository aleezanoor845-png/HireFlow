import type { CandidateApplication, CandidateInterview, CandidateProfile, CandidateProfileUpdate, DashboardData, Job, Skill } from '../types';
import { apiRequestTimeoutMs, DEFAULT_CV_ANALYSIS_TIMEOUT_MS, fetchWithTimeout, releaseFetchTimeout } from '../../../services/http';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/$/, '');
const API_TIMEOUT_MS = apiRequestTimeoutMs(import.meta.env.VITE_API_TIMEOUT_MS);
const CV_DOCUMENT_TIMEOUT_MS = apiRequestTimeoutMs(import.meta.env.VITE_CV_ANALYSIS_TIMEOUT_MS, DEFAULT_CV_ANALYSIS_TIMEOUT_MS);
type TokenProvider = () => string | null;
let tokenProvider: TokenProvider = () => null;

export function setCandidateAccessTokenProvider(provider: TokenProvider) {
  tokenProvider = provider;
}

async function request<T>(path: string, options: RequestInit = {}, timeoutMs = API_TIMEOUT_MS): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  const token = tokenProvider();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetchWithTimeout(`${API_BASE}${path}`, { ...options, headers }, timeoutMs);
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const payload = await response.json() as { message?: string | string[] };
      if (payload.message) message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    } catch { /* Keep the HTTP status message when the response is not JSON. */ }
    throw new Error(message);
  }
  if (response.status === 204) { releaseFetchTimeout(response); return undefined as T; }
  return response.json() as Promise<T>;
}

export const candidateApi = {
  dashboard: () => request<DashboardData>('/candidate/me/dashboard'),
  profile: () => request<CandidateProfile>('/candidate/me/profile'),
  updateProfile: (profile: CandidateProfileUpdate) => request<CandidateProfile>('/candidate/me/profile', { method: 'PATCH', body: JSON.stringify(profile) }),
  skillCatalog: () => request<Skill[]>('/candidate/skills/catalog'),
  skills: () => request<Skill[]>('/candidate/me/skills'),
  addSkill: (skillId: string) => request<Skill>('/candidate/me/skills', { method: 'POST', body: JSON.stringify({ skillId }) }),
  removeSkill: (skillId: string) => request<{ removed: boolean }>(`/candidate/me/skills/${skillId}`, { method: 'DELETE' }),
  uploadCv: async (file: File) => {
    const body = new FormData(); body.append('file', file);
    return request<CandidateProfile['cv']>('/candidate/me/cv', { method: 'POST', body }, CV_DOCUMENT_TIMEOUT_MS);
  },
  removeCv: () => request<{ removed: boolean }>('/candidate/me/cv', { method: 'DELETE' }),
  downloadCv: async (signal?: AbortSignal) => {
    const headers = new Headers(); const token = tokenProvider();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const response = await fetchWithTimeout(`${API_BASE}/candidate/me/cv`, { headers, ...(signal && { signal }) }, API_TIMEOUT_MS);
    if (!response.ok) throw new Error('Could not retrieve your CV. Please try again.');
    return response.blob();
  },
  jobs: (query: URLSearchParams) => request<{ items: Job[]; total: number }>(`/candidate/jobs?${query}`),
  job: (jobId: string) => request<Job>(`/candidate/jobs/${encodeURIComponent(jobId)}`),
  apply: (jobId: string) => request<CandidateApplication>(`/candidate/jobs/${encodeURIComponent(jobId)}/applications`, { method: 'POST' }),
  applications: () => request<CandidateApplication[]>('/candidate/me/applications'),
  application: (id: string) => request<CandidateApplication>(`/candidate/me/applications/${encodeURIComponent(id)}`),
  interviews: () => request<CandidateInterview[]>('/candidate/me/interviews'),
  respondToInterview: (id: string, data: { availability: 'ATTENDING' | 'DECLINED'; reason?: string; message?: string }) => request(`/candidate/me/interviews/${encodeURIComponent(id)}/response`, { method: 'PATCH', body: JSON.stringify(data) }),
  offers: () => request<CandidateOfferLetter[]>('/candidate/me/offers'),
  acknowledgeOffer: (id: string) => request<{ id: string; candidateViewedAt: string }>(`/candidate/me/offers/${encodeURIComponent(id)}/acknowledge`, { method: 'PATCH' }),
  respondToOffer: (id: string, status: 'ACCEPTED' | 'REJECTED') => request<{ id: string; status: string; respondedAt?: string }>(`/candidate/me/offers/${encodeURIComponent(id)}/respond`, { method: 'POST', body: JSON.stringify({ status }) }),
};

export interface CandidateOfferLetter { id: string; applicationId: string; candidateName: string; companyName: string; jobTitle: string; offerDate: string; letterText: string; generatedAt: string; candidateViewedAt: string | null; status: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'WITHDRAWN'; compensationDetails: string | null; employmentType: string | null; proposedStartDate: string | null; expiresAt: string | null; additionalDetails: string | null; respondedAt: string | null }
