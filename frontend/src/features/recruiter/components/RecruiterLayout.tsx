import { useEffect, useState } from 'react';
import { Building2, BriefcaseBusiness, CalendarDays, LayoutDashboard, LogOut, Menu, UsersRound, X } from 'lucide-react';
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { clearAccessToken } from '../../../services/session';
import { workspacePathForRole } from '../../../services/auth';
import { recruiterApi, type RecruiterUser } from '../services/api';
import { AccountMenu } from '../../shared/AccountMenu';
import { useProfileAvatarUrl } from '../../shared/useProfileAvatarUrl';
import { NotificationBell } from '../../shared/NotificationBell';
import { OrcaAssistant } from '../../shared/OrcaAssistant';

export function RecruiterLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<RecruiterUser | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready'>('loading');
  const [redirectTo, setRedirectTo] = useState<string | null>(null);
  const [companyOptions, setCompanyOptions] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  const avatarUrl = useProfileAvatarUrl(user?.id ?? '');

  useEffect(() => { if (selectedCompanyId) localStorage.setItem('hireflow-company-id', selectedCompanyId); }, [selectedCompanyId]);

  useEffect(() => {
    let active = true;
    recruiterApi.me().then(({ user: current }) => {
      if (!active) return;
      if (current.role !== 'RECRUITER') {
        const destination = workspacePathForRole(current.role);
        if (destination) setRedirectTo(destination);
        else { clearAccessToken(); navigate('/login', { replace: true }); }
        return;
      }
      setUser(current);
      setStatus('ready');
      recruiterApi.companies().then((companies) => {
        if (!active) return;
        setCompanyOptions(companies.map(({ id, name }) => ({ id, name })));
        const routeCompanyId = location.pathname.match(/\/companies\/([^/]+)/)?.[1];
        setSelectedCompanyId(routeCompanyId && companies.some((company) => company.id === routeCompanyId) ? routeCompanyId : companies[0]?.id ?? '');
      }).catch(() => { if (active) setCompanyOptions([]); });
    }).catch(() => { if (active) { clearAccessToken(); navigate('/login', { replace: true }); } });
    return () => { active = false; };
  }, [navigate, location.pathname]);

  useEffect(() => {
    const update = (event: Event) => {
      const nextUser = (event as CustomEvent<RecruiterUser>).detail;
      if (nextUser?.role === 'RECRUITER') setUser(nextUser);
    };
    window.addEventListener('hireflow-profile-updated', update);
    return () => window.removeEventListener('hireflow-profile-updated', update);
  }, []);

  function logout() {
    clearAccessToken();
    setUser(null);
    setStatus('loading');
    navigate('/login', { replace: true });
  }

  if (redirectTo) return <Navigate to={redirectTo} replace />;
  if (status === 'loading') return <main className="recruiter-gate"><p>Checking your recruiter access…</p></main>;

  return <div className="app-shell recruiter-shell">
    {menuOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><span className="brand-mark"><img src="/assets/hireflow-orca.png" alt="" /></span><span className="brand-name">HireFlow<span>Recruiter space</span></span><button className="icon-button sidebar-close" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X size={18} /></button></div>
      <div className="workspace-label">YOUR WORKSPACE</div>
      <nav className="primary-nav" aria-label="Recruiter navigation">
        <NavLink to="/recruiter" end onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><LayoutDashboard size={18} /><span>Overview</span></NavLink>
        {selectedCompanyId && <>
          <NavLink to={`/recruiter/companies/${selectedCompanyId}`} onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-link ${isActive && location.pathname === `/recruiter/companies/${selectedCompanyId}` ? 'active' : ''}`}><BriefcaseBusiness size={18} /><span>Jobs</span></NavLink>
          <NavLink to={`/recruiter/companies/${selectedCompanyId}/applications`} onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><UsersRound size={18} /><span>Applicants</span></NavLink>
          <NavLink to={`/recruiter/companies/${selectedCompanyId}/interviews`} onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><CalendarDays size={18} /><span>Interviews</span></NavLink>
        </>}
      </nav>
      {companyOptions.length > 1 && <label className="recruiter-company-switcher">Company<select value={selectedCompanyId} onChange={(event) => { setSelectedCompanyId(event.target.value); navigate(`/recruiter/companies/${event.target.value}`); }} aria-label="Choose company workspace">{companyOptions.map((company) => <option key={company.id} value={company.id}>{company.name}</option>)}</select></label>}
      <div className="recruiter-sidebar-note"><Building2 size={19} /><p>Build a thoughtful team.</p><span>Shape each opportunity with care.</span></div>
      <div className="sidebar-bottom"><div className="account-summary"><span className="account-avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : user?.fullName?.slice(0, 1) ?? 'R'}</span><span className="account-text"><strong>{user?.fullName ?? 'Recruiter'}</strong><small>{user?.email}</small></span><button className="icon-button workspace-logout recruiter-logout" onClick={logout}><LogOut size={15} /><span>Log out</span></button></div></div>
    </aside>
    <div className="main-column">
      <header className="topbar"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={20} /></button><div className="breadcrumbs"><span>Recruiter space</span><span className="crumb-divider">/</span><strong>{location.pathname.includes('/companies/') ? 'Company workspace' : location.pathname.endsWith('/profile') ? 'My profile' : 'Overview'}</strong></div><div className="topbar-actions">{user && <><NotificationBell role="RECRUITER" companyId={selectedCompanyId} /><span className="recruiter-user-label">{user.fullName ?? 'Recruiter'}</span><AccountMenu user={user} roleLabel="Recruiter" profilePath="/recruiter/profile" onLogout={logout} /></>}</div></header>
      {user && <OrcaAssistant role="RECRUITER" companyId={selectedCompanyId} />}
      <main className="page-content"><Outlet /></main>
    </div>
  </div>;
}
