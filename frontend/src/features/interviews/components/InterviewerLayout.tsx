import { useEffect, useState } from 'react';
import { CalendarDays, LogOut } from 'lucide-react';
import { Navigate, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { clearAccessToken } from '../../../services/session';
import { interviewerApi, type InterviewerUser } from '../services/api';

export function InterviewerLayout() {
  const navigate = useNavigate();
  const [user, setUser] = useState<InterviewerUser | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'denied'>('loading');

  useEffect(() => {
    let active = true;
    interviewerApi.me().then(({ user: current }) => {
      if (!active) return;
      if (current.role !== 'INTERVIEWER') {
        setState('denied');
        return;
      }
      setUser(current);
      setState('ready');
    }).catch(() => { if (active) setState('denied'); });
    return () => { active = false; };
  }, []);

  if (state === 'loading') return <main className="recruiter-gate"><p>Checking interviewer access…</p></main>;
  if (state === 'denied') return <Navigate to="/interviewer/login" replace />;

  return <div className="app-shell recruiter-shell interviewer-shell">
    <aside className="sidebar">
      <div className="brand-lockup"><span className="brand-mark"><img src="/assets/hireflow-orca.png" alt="" /></span><span className="brand-name">HireFlow<span>Interviewer space</span></span></div>
      <div className="workspace-label">YOUR WORKSPACE</div>
      <nav className="primary-nav" aria-label="Interviewer navigation"><NavLink to="/interviewer" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><CalendarDays size={18} /><span>My interviews</span></NavLink></nav>
      <div className="sidebar-bottom"><div className="account-summary"><span className="account-avatar">{user?.fullName?.slice(0, 1) ?? 'I'}</span><span className="account-text"><strong>{user?.fullName ?? 'Interviewer'}</strong><small>{user?.email}</small></span><button className="icon-button recruiter-logout" aria-label="Sign out" onClick={() => { clearAccessToken(); navigate('/interviewer/login'); }}><LogOut size={16} /></button></div></div>
    </aside>
    <div className="main-column"><header className="topbar"><div className="breadcrumbs"><span>Interviewer space</span><span className="crumb-divider">/</span><strong>My interviews</strong></div><span className="recruiter-user-label">{user?.fullName}</span></header><main className="page-content"><Outlet /></main></div>
  </div>;
}
