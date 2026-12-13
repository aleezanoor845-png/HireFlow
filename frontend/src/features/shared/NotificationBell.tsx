import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, Volume2, VolumeX } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { notificationsApi, type NotificationItem } from './notifications';

function playNotice() {
  try {
    const context = new AudioContext(); const oscillator = context.createOscillator(); const gain = context.createGain();
    oscillator.frequency.value = 660; gain.gain.setValueAtTime(0.035, context.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + 0.14);
    oscillator.connect(gain); gain.connect(context.destination); oscillator.start(); oscillator.stop(context.currentTime + 0.15); oscillator.onended = () => void context.close();
  } catch { /* Browser audio may be unavailable or blocked until user interaction. */ }
}

export function NotificationBell({ role, companyId = '' }: { role: 'CANDIDATE' | 'RECRUITER' | 'INTERVIEWER'; companyId?: string }) {
  const [items, setItems] = useState<NotificationItem[]>([]); const [unread, setUnread] = useState(0); const [open, setOpen] = useState(false); const [error, setError] = useState('');
  const [sound, setSound] = useState(() => localStorage.getItem('hireflow-notification-sound') !== 'off');
  const seen = useRef<Set<string> | null>(null); const navigate = useNavigate(); const location = useLocation();
  async function load(announce = false) {
    try {
      const result = await notificationsApi.list(); const fresh = result.items.filter((item) => !seen.current?.has(item.id));
      if (announce && seen.current && fresh.some((item) => !item.readAt)) { setItems((current) => [...fresh, ...current].slice(0, 50)); if (sound) playNotice(); }
      seen.current = new Set(result.items.map((item) => item.id)); setItems(result.items); setUnread(result.unreadCount); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Notifications are unavailable.'); }
  }
  useEffect(() => { void load(); const timer = window.setInterval(() => void load(true), 30_000); return () => window.clearInterval(timer); }, [sound]);
  async function openItem(item: NotificationItem) {
    if (!item.readAt) { try { await notificationsApi.read(item.id); } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not mark as read.'); } }
    setOpen(false);
    if (!item.referenceId) return;
    if (item.referenceType === 'OFFER') navigate(`/offers?open=${encodeURIComponent(item.referenceId)}`);
    else if (item.referenceType === 'INTERVIEW') navigate(role === 'CANDIDATE' ? `/interviews?open=${encodeURIComponent(item.referenceId)}` : role === 'INTERVIEWER' ? `/interviewer?view=scheduled&open=${encodeURIComponent(item.referenceId)}` : (companyId ? `/recruiter/companies/${companyId}/interviews?open=${encodeURIComponent(item.referenceId)}` : '/recruiter'));
    else if (item.referenceType === 'APPLICATION') navigate(role === 'CANDIDATE' ? `/applications/${encodeURIComponent(item.referenceId)}` : (companyId ? `/recruiter/companies/${companyId}/applications?applicationId=${encodeURIComponent(item.referenceId)}` : '/recruiter'));
    await load();
  }
  return <div className="notification-center"><button className="icon-button notification-trigger" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-expanded={open} onClick={() => { setOpen((value) => !value); if (!open) void load(); }}><Bell size={18} />{unread > 0 && <span>{unread > 99 ? '99+' : unread}</span>}</button>{open && <section className="notification-panel" aria-label="Notifications"><header><strong>Notifications</strong><button className="text-action" onClick={async () => { await notificationsApi.readAll(); await load(); }}><CheckCheck size={15} /> Mark all read</button></header><label className="notification-sound"><input type="checkbox" checked={sound} onChange={(event) => { setSound(event.target.checked); localStorage.setItem('hireflow-notification-sound', event.target.checked ? 'on' : 'off'); }} />{sound ? <Volume2 size={15} /> : <VolumeX size={15} />} Sound</label>{error && <p role="alert" className="recruiter-error">{error}</p>}{items.length ? <ul>{items.slice(0, 10).map((item) => <li key={item.id}><button className={item.readAt ? '' : 'unread'} onClick={() => void openItem(item)}><strong>{item.title}</strong><span>{item.description}</span><time>{new Date(item.createdAt).toLocaleString(undefined, { timeZone: "Asia/Karachi" })}</time></button></li>)}</ul> : <p className="notification-empty">No notifications yet.</p>}<button className="notification-history-link" onClick={() => { setOpen(false); navigate(`${location.pathname.startsWith('/recruiter') ? '/recruiter' : location.pathname.startsWith('/interviewer') ? '/interviewer' : ''}/notifications`); }}>View notification history</button></section>}</div>;
}
