import { readAccessToken } from './session';
import { apiRequestTimeoutMs, fetchWithTimeout, releaseFetchTimeout } from './http';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/$/, '');
const API_TIMEOUT_MS = apiRequestTimeoutMs(import.meta.env.VITE_API_TIMEOUT_MS);

export interface AuthUser {
  id: string;
  email: string | null;
  fullName: string | null;
  role: string;
}

export interface AuthResult {
  accessToken?: string;
  pendingApproval?: boolean;
  user: AuthUser;
}

export type PortalRole = 'CANDIDATE' | 'RECRUITER' | 'INTERVIEWER' | 'ADMIN';

export class AuthApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'AuthApiError';
  }
}

async function request<T>(path: string, body?: object, authenticated = false, method?: string, signal?: AbortSignal): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  if (body) headers.set('Content-Type', 'application/json');
  if (authenticated) {
    const token = readAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetchWithTimeout(`${API_BASE}${path}`, {
    method: method ?? (body ? 'POST' : 'GET'),
    headers,
    ...(body && { body: JSON.stringify(body) }),
    ...(signal && { signal }),
  }, API_TIMEOUT_MS);
  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const payload = await response.json() as { message?: string | string[] };
      if (payload.message) message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    } catch { }
    throw new AuthApiError(response.status, message);
  }
  return response.json() as Promise<T>;
}

export const authApi = {
  login: (email: string, password: string, role: PortalRole) => request<AuthResult>('/auth/login', { email, password, role }),
  registerAccount: (data: { email: string; fullName: string; password: string; role: PortalRole; requestedCompanyName?: string }) =>
    request<AuthResult>('/auth/register', data),
  me: (signal?: AbortSignal) => request<{ user: AuthUser }>('/auth/me', undefined, true, undefined, signal),
  updateProfile: (fullName: string) => request<{ user: AuthUser }>('/auth/me/profile', { fullName }, true, 'PATCH'),
  uploadAvatar: async (file: File) => {
    const headers = new Headers({ Accept: 'application/json' });
    const token = readAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const data = new FormData();
    data.set('file', file);
    const response = await fetchWithTimeout(`${API_BASE}/auth/me/avatar`, { method: 'POST', headers, body: data }, API_TIMEOUT_MS);
    if (!response.ok) {
      let message = `Request failed (${response.status}).`;
      try { const payload = await response.json() as { message?: string | string[] }; if (payload.message) message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message; } catch { }
      throw new AuthApiError(response.status, message);
    }
    return response.json() as Promise<{ uploaded: boolean; mimeType: string }>;
  },
  avatar: async () => {
    const headers = new Headers();
    const token = readAccessToken();
    if (token) headers.set('Authorization', `Bearer ${token}`);
    const response = await fetchWithTimeout(`${API_BASE}/auth/me/avatar`, { headers }, API_TIMEOUT_MS);
    if (response.status === 404) { releaseFetchTimeout(response); void response.body?.cancel().catch(() => undefined); return null; }
    if (!response.ok) throw new AuthApiError(response.status, 'Profile image could not be loaded.');
    return response.blob();
  },
  removeAvatar: async () => request<{ removed: boolean }>('/auth/me/avatar', undefined, true, 'DELETE'),
};

export function workspacePathForRole(role: string): string | null {
  switch (role) {
    case 'CANDIDATE': return '/';
    case 'RECRUITER': return '/recruiter';
    case 'INTERVIEWER': return '/interviewer';
    case 'ADMIN': return '/admin';
    default: return null;
  }
}
