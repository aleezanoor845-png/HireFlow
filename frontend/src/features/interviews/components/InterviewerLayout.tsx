import { useEffect, useState } from 'react';
import { CalendarDays, ClipboardCheck, History, LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { clearAccessToken } from '../../../services/session';
import { workspacePathForRole } from '../../../services/auth';
import { interviewerApi, type InterviewerUser } from '../services/api';
import { AccountMenu } from '../../shared/AccountMenu';
import { useProfileAvatarUrl } from '../../shared/useProfileAvatarUrl';
import { NotificationBell } from '../../shared/NotificationBell';
import { OrcaAssistant } from '../../shared/OrcaAssistant';

export function InterviewerLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const currentView = new URLSearchParams(location.search).get('view') ?? 'overview';
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<InterviewerUser | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'denied'>('loading');
  const [redirectTo, setRedirectTo] = useState<string | null>(null);
  const avatarUrl = useProfileAvatarUrl(user?.id ?? '');

  useEffect(() => {
    let active = true;
    interviewerApi.me().then(({ user: current }) => {
      if (!active) return;
      if (current.role !== 'INTERVIEWER') {
        const destination = workspacePathForRole(current.role);
        if (destination) setRedirectTo(destination);
        else clearAccessToken();
        setState('denied');
        return;
      }
      setUser(current);
      setState('ready');
    }).catch(() => { if (active) { clearAccessToken(); setState('denied'); } });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const update = (event: Event) => {
      const nextUser = (event as CustomEvent<InterviewerUser>).detail;
      if (nextUser?.role === 'INTERVIEWER') setUser(nextUser);
    };
    window.addEventListener('hireflow-profile-updated', update);
    return () => window.removeEventListener('hireflow-profile-updated', update);
  }, []);

  function logout() {
    clearAccessToken();
    setUser(null);
    setState('loading');
    navigate('/login', { replace: true });
  }

  if (state === 'loading') return <main className="recruiter-gate"><p>Checking interviewer access…</p></main>;
  if (redirectTo) return <Navigate to={redirectTo} replace />;
  if (state === 'denied') return <Navigate to="/login" replace />;

  return <div className="app-shell recruiter-shell interviewer-shell">
    {menuOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><span className="brand-mark"><img src="/assets/hireflow-orca.png" alt="" /></span><span className="brand-name">HireFlow<span>Interviewer space</span></span><button className="icon-button sidebar-close" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X size={18} /></button></div>
      <div className="workspace-label">YOUR WORKSPACE</div>
      <nav className="primary-nav" aria-label="Interviewer navigation">
        {[
          { view: 'overview', label: 'Overview', Icon: LayoutDashboard },
          { view: 'scheduled', label: 'My interviews', Icon: CalendarDays },
          { view: 'evaluations', label: 'Evaluations', Icon: ClipboardCheck },
          { view: 'history', label: 'History', Icon: History },
        ].map(({ view, label, Icon }) => <NavLink key={view} to={view === 'overview' ? '/interviewer' : `/interviewer?view=${view}`} end onClick={() => setMenuOpen(false)} className={`nav-link ${currentView === view ? 'active' : ''}`}><Icon size={18} /><span>{label}</span></NavLink>)}
      </nav>
      <div className="sidebar-bottom"><div className="account-summary"><span className="account-avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : user?.fullName?.slice(0, 1) ?? 'I'}</span><span className="account-text"><strong>{user?.fullName ?? 'Interviewer'}</strong><small>{user?.email}</small></span><button className="icon-button workspace-logout recruiter-logout" onClick={logout}><LogOut size={15} /><span>Log out</span></button></div></div>
    </aside>
    <div className="main-column"><header className="topbar"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={20} /></button><div className="breadcrumbs"><span>Interviewer space</span><span className="crumb-divider">/</span><strong>{location.pathname.endsWith('/profile') ? 'My profile' : 'My interviews'}</strong></div><div className="topbar-actions">{user && <><NotificationBell role="INTERVIEWER" /><span className="recruiter-user-label">{user.fullName ?? 'Interviewer'}</span><AccountMenu user={user} roleLabel="Interviewer" profilePath="/interviewer/profile" onLogout={logout} /></>}</div></header><main className="page-content"><Outlet /></main></div>
    {user && <OrcaAssistant role="INTERVIEWER" />}
  </div>;
}
