import { useEffect, useState, type FormEvent } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BriefcaseBusiness, CalendarDays, CircleUserRound, LayoutDashboard, Menu, Search, X } from 'lucide-react';

const links = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/jobs', label: 'Find jobs', icon: Search },
  { to: '/applications', label: 'My applications', icon: BriefcaseBusiness },
  { to: '/interviews', label: 'Interviews', icon: CalendarDays },
  { to: '/profile', label: 'My profile', icon: CircleUserRound },
];

export function CandidateLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    setGlobalSearch(location.pathname === '/jobs' ? new URLSearchParams(location.search).get('search') ?? '' : '');
  }, [location.pathname, location.search]);
  function searchJobs(event: FormEvent) {
    event.preventDefault();
    const term = globalSearch.trim();
    navigate(term ? `/jobs?search=${encodeURIComponent(term)}` : '/jobs');
  }
  return (
    <div className="app-shell">
      {menuOpen && <button className="mobile-scrim" aria-label="Close navigation" onClick={() => setMenuOpen(false)} />}
      <aside className={`sidebar ${menuOpen ? 'sidebar-open' : ''}`}>
        <div className="brand-lockup">
          <span className="brand-mark"><img src="/assets/hireflow-orca.png" alt="" /></span>
          <span className="brand-name">HireFlow<span>Candidate space</span></span>
          <button className="icon-button sidebar-close" aria-label="Close navigation" onClick={() => setMenuOpen(false)}><X size={18} /></button>
        </div>
        <div className="workspace-label">YOUR JOURNEY</div>
        <nav className="primary-nav" aria-label="Candidate navigation">
          {links.map(({ to, label, icon: Icon, end }) => <NavLink key={to} to={to} end={end} onClick={() => setMenuOpen(false)} className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}><Icon size={18} strokeWidth={1.8} /><span>{label}</span></NavLink>)}
        </nav>
        <div className="sidebar-note">
          <div className="note-wave"><span /><span /><span /></div>
          <p>Every next step starts somewhere.</p>
          <span>Keep your profile current to make a strong first impression.</span>
          <NavLink to="/profile" onClick={() => setMenuOpen(false)}>Review your profile <span aria-hidden="true">↗</span></NavLink>
        </div>
        <div className="sidebar-bottom">
          <div className="account-summary"><span className="account-avatar">C</span><span className="account-text"><strong>Candidate</strong><small>Personal workspace</small></span></div>
        </div>
      </aside>
      <div className="main-column">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumbs"><span>Candidate space</span><span className="crumb-divider">/</span><strong>{links.find((link) => link.to === location.pathname)?.label ?? 'Details'}</strong></div>
          <div className="topbar-actions">
          <form className="global-search" onSubmit={searchJobs}><Search size={16} /><input aria-label="Search HireFlow" value={globalSearch} onChange={(event) => setGlobalSearch(event.target.value)} placeholder="Search roles, skills, companies" /><kbd>Enter</kbd></form>
            <button className="icon-button mobile-search-button" aria-label="Search jobs" onClick={() => navigate('/jobs')}><Search size={18} /></button>
            <span className="topbar-avatar" aria-label="Candidate account">C</span>
          </div>
        </header>
        <main className="page-content" key={location.pathname}><Outlet /></main>
      </div>
    </div>
  );
}
