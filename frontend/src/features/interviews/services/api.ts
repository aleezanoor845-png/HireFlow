import { readAccessToken } from '../../../services/session';
import { apiRequestTimeoutMs, fetchWithTimeout, releaseFetchTimeout } from '../../../services/http';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/$/, '');
const API_TIMEOUT_MS = apiRequestTimeoutMs(import.meta.env.VITE_API_TIMEOUT_MS);

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Accept', 'application/json');
  if (options.body) headers.set('Content-Type', 'application/json');
  const token = readAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const response = await fetchWithTimeout(`${API_BASE}${path}`, { ...options, headers }, API_TIMEOUT_MS);
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const payload = await response.json() as { message?: string | string[] };
      if (payload.message) message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    } catch { }
    throw new Error(message);
  }
  if (response.status === 204) { releaseFetchTimeout(response); return undefined as T; }
  return response.json() as Promise<T>;
}

export interface InterviewerUser { id: string; email: string | null; fullName: string | null; role: string }
export interface AssignedInterview {
  id: string; applicationId: string; startsAt: string; durationMinutes: number; interviewType: string;
  location: string | null; meetingUrl: string | null; status: string; applicationStatus: string;
  jobTitle: string; companyName: string; candidateName: string | null;
  evaluation: { id: string; overallScore: number; feedback: string } | null;
  interviewKitSnapshot: { name: string; roundLabel: string; questions: Array<{ text: string; category?: string; guidance?: string }>; criteria: Array<{ name: string; required: boolean }> } | null;
  candidateEmail: string | null; candidateTitle: string | null; candidateLocation: string | null; candidatePhone: string | null; candidateSummary: string | null;
  candidateAvailability: 'PENDING' | 'ATTENDING' | 'DECLINED'; candidateResponseReason: string | null; candidateResponseMessage: string | null;
  attendanceOutcome: 'PENDING' | 'ATTENDED' | 'NO_SHOW'; cancellationReason: string | null;
}

export const interviewerApi = {
  login: (email: string, password: string) => request<{ accessToken: string; user: InterviewerUser }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  me: () => request<{ user: InterviewerUser }>('/auth/me'),
  assigned: () => request<AssignedInterview[]>('/interviewer/me/interviews'),
  submitEvaluation: (id: string, data: object) => request(`/interviewer/interviews/${id}/evaluation`, { method: 'POST', body: JSON.stringify(data) }),
  recordAttendance: (id: string, outcome: 'ATTENDED' | 'NO_SHOW') => request(`/interviewer/interviews/${id}/attendance`, { method: 'PATCH', body: JSON.stringify({ outcome }) }),
};
