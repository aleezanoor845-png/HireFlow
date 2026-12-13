import { readAccessToken } from '../../services/session';
import { fetchWithTimeout } from '../../services/http';
const API = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api').replace(/\/$/, '');
export interface NotificationItem { id: string; category: string; notificationType: string; title: string; description: string; referenceType: string | null; referenceId: string | null; readAt: string | null; createdAt: string }
async function request<T>(path: string, method = 'GET'): Promise<T> {
  const token = readAccessToken(); const response = await fetchWithTimeout(`${API}/me/notifications${path}`, { method, headers: { Accept: 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
  if (!response.ok) throw new Error(`Notifications could not be loaded (${response.status}).`);
  return response.json() as Promise<T>;
}
export const notificationsApi = { list: () => request<{ items: NotificationItem[]; unreadCount: number }>(''), read: (id: string) => request(`/` + `${encodeURIComponent(id)}/read`, 'PATCH'), readAll: () => request<{ updated: number }>('/read-all', 'PATCH') };
