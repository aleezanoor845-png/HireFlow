import { readAccessToken } from '../../../services/session';
import { apiRequestTimeoutMs, fetchWithTimeout } from '../../../services/http';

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
    let message = `Request failed (${response.status}).`;
    try { const body = await response.json() as { message?: string | string[] }; if (body.message) message = Array.isArray(body.message) ? body.message.join(' ') : body.message; } catch { }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export interface AdminAccount { id: string; email: string | null; fullName: string | null; role: string; status: string; requestedCompanyName: string | null; createdAt: string; reviewedAt?: string | null; reviewNote?: string | null; companyNames?: string; companyCount?: number }
export interface AdminCompany { id: string; name: string; industry: string | null; location: string | null; website?: string | null; description?: string | null; createdAt: string; ownerName: string | null; ownerEmail: string | null; memberCount?: number }
export interface AdminDashboard { totalUsers: number; candidates: number; recruiters: number; interviewers: number; pendingRecruiters: number; pendingInterviewers: number; pendingRequests: number; approvedAccounts: number; rejectedAccounts: number; companies: number; recentRegistrations: number }
export interface AdminPage<T> { items: T[]; total: number; page: number; pageSize: number; pageCount: number }

export const adminApi = {
  dashboard: () => request<AdminDashboard>('/admin/dashboard'),
  pendingAccounts: () => request<AdminAccount[]>('/admin/accounts/pending'),
  accounts: (filters: { role?: string; status?: string; search?: string; page?: number; pageSize?: number; sortBy?: string; direction?: string } = {}) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== '') params.set(key, String(value));
    return request<AdminPage<AdminAccount>>(`/admin/accounts${params.size ? `?${params}` : ''}`);
  },
  account: (id: string) => request<AdminAccount & { companies: Array<{ id: string; name: string; membershipRole: string }> }>(`/admin/accounts/${id}`),
  companies: () => request<AdminCompany[]>('/admin/companies'),
  company: (id: string) => request<AdminCompany & { website: string | null; description: string | null; createdByUserId: string; members: Array<{ id: string; fullName: string | null; email: string | null; role: string; status: string; membershipRole: string; joinedAt: string }> }>(`/admin/companies/${id}`),
  review: (id: string, decision: 'APPROVE' | 'REJECT', note = '') => request(`/admin/accounts/${id}/review`, { method: 'PATCH', body: JSON.stringify({ decision, note }) }),
};
