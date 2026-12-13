import { useEffect, useState } from 'react';
import { CheckCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { notificationsApi, type NotificationItem } from './notifications';

export function NotificationHistoryPage({ role, companyId = '' }: { role: 'CANDIDATE' | 'RECRUITER' | 'INTERVIEWER'; companyId?: string }) {
  const scopedCompanyId = companyId || (role === 'RECRUITER' ? localStorage.getItem('hireflow-company-id') ?? '' : '');
  const [items, setItems] = useState<NotificationItem[]>([]); const [error, setError] = useState(''); const navigate = useNavigate();
  async function load() { try { const data = await notificationsApi.list(); setItems(data.items); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Notification history could not be loaded.'); } }
  useEffect(() => { void load(); }, []);
  async function open(item: NotificationItem) {
    try { if (!item.readAt) await notificationsApi.read(item.id); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Notification could not be marked read.'); }
    if (!item.referenceId) return;
    const destination = item.referenceType === 'OFFER' ? `/offers?open=${item.referenceId}` : item.referenceType === 'APPLICATION' ? (role === 'CANDIDATE' ? `/applications/${item.referenceId}` : scopedCompanyId ? `/recruiter/companies/${scopedCompanyId}/applications?applicationId=${item.referenceId}` : '/recruiter') : role === 'CANDIDATE' ? `/interviews?open=${item.referenceId}` : role === 'INTERVIEWER' ? `/interviewer?view=scheduled&open=${item.referenceId}` : scopedCompanyId ? `/recruiter/companies/${scopedCompanyId}/interviews?open=${item.referenceId}` : '/recruiter';
    navigate(destination);
  }
  return <section className="notification-history"><div className="recruiter-page-heading"><div><span className="eyebrow">YOUR UPDATES</span><h1>Notification history</h1><p>Review updates related to your HireFlow workspace.</p></div><button className="button button-secondary" onClick={async () => { await notificationsApi.readAll(); await load(); }}><CheckCheck size={15} /> Mark all read</button></div>{error && <p role="alert">{error}</p>}{items.length ? items.map((item) => <button className={`notification-history-item ${item.readAt ? '' : 'unread'}`} key={item.id} onClick={() => void open(item)}><strong>{item.title}</strong><span>{item.description}</span><time>{new Date(item.createdAt).toLocaleString(undefined, { timeZone: "Asia/Karachi" })}</time></button>) : <div className="surface candidate-empty"><h2>No notifications yet</h2><p>New application and interview updates will appear here.</p></div>}</section>;
}
