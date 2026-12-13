import { fetchWithTimeout } from '../../services/http';
import { readAccessToken } from '../../services/session';
import type { OrcaStatus } from './orca-status';

const apiBase = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/$/, '');
const timeoutMs = 28_000;

export type OrcaMessage = { role: 'user' | 'assistant'; content: string };
export type { OrcaStatus } from './orca-status';

async function request<T>(path: string, body?: unknown): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' });
  const token = readAccessToken();
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  const response = await fetchWithTimeout(`${apiBase}${path}`, { method: body === undefined ? 'GET' : 'POST', headers, body: body === undefined ? undefined : JSON.stringify(body) }, timeoutMs);
  if (!response.ok) {
    let message = `Orca could not complete that request (${response.status}).`;
    try {
      const payload = await response.json() as { message?: string | string[] };
      if (payload.message) message = Array.isArray(payload.message) ? payload.message.join(' ') : payload.message;
    } catch { }
    throw new Error(message);
  }
  return response.json() as Promise<T>;
}

export const orcaApi = {
  status: () => request<OrcaStatus>('/assistant/orca/status'),
  chat: (messages: OrcaMessage[], companyId?: string) => request<{ reply: string }>('/assistant/orca/chat', { messages, providerNoticeAccepted: true, ...(companyId ? { companyId } : {}) }),
};
