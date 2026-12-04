import { useEffect, useState } from 'react';
import { Building2, LayoutDashboard, LogOut, Menu, X } from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { clearAccessToken } from '../../../services/session';
import { recruiterApi, type RecruiterUser } from '../services/api';

const links = [
  { to: '/recruiter', label: 'Overview', icon: LayoutDashboard, end: true },
];

export function RecruiterLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<RecruiterUser | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'denied'>('loading');
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    recruiterApi.me().then(({ user: current }) => {
      if (!active) return;
      if (current.role !== 'RECRUITER') {
        setStatus('denied');
        return;
      }
      setUser(current);
      setStatus('ready');
    }).catch(() => { if (active) navigate('/recruiter/login', { replace: true }); });
    return () => { active = false; };
  }, [navigate]);

  if (status === 'loading') return <main className="recruiter-gate"><p>Checking your recruiter access…</p></main>;
  if (status === 'denied') return <main className="recruiter-gate"><h1>Recruiter access required</h1><p>This workspace is available to recruiter accounts.</p><button className="button button-secondary" onClick={() => { clearAccessToken(); navigate('/recruiter/login'); }}>Sign in with another account</button></main>;

  return <div className="app-shell recruiter-shell">
    {menuOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
    <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
      <div className="brand-lockup"><span className="brand-mark"><img src="/assets/hireflow-orca.png" alt="" /></span><span className="brand-name">HireFlow<span>Recruiter space</span></span><button className="icon-button sidebar-close" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X size={18} /></button></div>
      <div className="workspace-label">YOUR WORKSPACE</div>
      <nav className="primary-nav" aria-label="Recruiter navigation">{links.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18} /><span>{label}</span></NavLink>)}</nav>
      <div className="recruiter-sidebar-note"><Building2 size={19} /><p>Build a thoughtful team.</p><span>Shape each opportunity with care.</span></div>
      <div className="sidebar-bottom"><div className="account-summary"><span className="account-avatar">{user?.fullName?.slice(0, 1) ?? 'R'}</span><span className="account-text"><strong>{user?.fullName ?? 'Recruiter'}</strong><small>{user?.email}</small></span><button className="icon-button recruiter-logout" aria-label="Sign out" onClick={() => { clearAccessToken(); navigate('/recruiter/login'); }}><LogOut size={16} /></button></div></div>
    </aside>
    <div className="main-column">
      <header className="topbar"><button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={20} /></button><div className="breadcrumbs"><span>Recruiter space</span><span className="crumb-divider">/</span><strong>{location.pathname.includes('/companies/') ? 'Company workspace' : 'Overview'}</strong></div><div className="topbar-actions"><span className="recruiter-user-label">{user?.fullName ?? 'Recruiter'}</span><span className="topbar-avatar">{user?.fullName?.slice(0, 1) ?? 'R'}</span></div></header>
      <main className="page-content"><Outlet /></main>
    </div>
  </div>;
}
