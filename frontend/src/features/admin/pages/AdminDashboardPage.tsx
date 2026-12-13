import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Building2, Check, ChevronLeft, ChevronRight, ClipboardList, LayoutDashboard, LogOut, Search, ShieldCheck, Users, UserRound, X } from 'lucide-react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { authApi, workspacePathForRole } from '../../../services/auth';
import { clearAccessToken } from '../../../services/session';
import { adminApi, type AdminAccount, type AdminCompany, type AdminDashboard, type AdminPage } from '../services/api';
import './admin.css';

const roleRoutes = [
  { role: 'CANDIDATE', label: 'Candidates' },
  { role: 'RECRUITER', label: 'Recruiters' },
  { role: 'INTERVIEWER', label: 'Interviewers' },
];
const roleLabel = (value: string) => value.charAt(0) + value.slice(1).toLowerCase();

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [totals, setTotals] = useState<AdminDashboard | null>(null);
  const [pending, setPending] = useState<AdminAccount[]>([]);
  const [accountPage, setAccountPage] = useState<AdminPage<AdminAccount> | null>(null);
  const [companies, setCompanies] = useState<AdminCompany[]>([]);
  const [account, setAccount] = useState<(AdminAccount & { companies: Array<{ id: string; name: string; membershipRole: string }> }) | null>(null);
  const [company, setCompany] = useState<Awaited<ReturnType<typeof adminApi.company>> | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [searchText, setSearchText] = useState('');

  const path = location.pathname.replace(/\/$/, '') || '/admin';
  const params = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const pageNumber = Number(params.get('page') || 1);
  const pageSize = 12;
  const accountRole = path.startsWith('/admin/accounts/') ? path.split('/')[3]?.toUpperCase() : undefined;
  const isAccountDirectory = path === '/admin/accounts' || path.startsWith('/admin/accounts/');
  const isAccountDetail = path.startsWith('/admin/account/');
  const isCompanyDetail = path.startsWith('/admin/company/');
  const view = path === '/admin/requests' ? 'requests' : isAccountDetail ? 'account-detail' : isCompanyDetail ? 'company-detail' : path === '/admin/companies' ? 'companies' : isAccountDirectory ? 'accounts' : 'overview';

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const summary = await adminApi.dashboard();
      setTotals(summary);
      if (view === 'overview' || view === 'requests') setPending(await adminApi.pendingAccounts());
      if (view === 'overview' || view === 'companies') setCompanies(await adminApi.companies());
      if (view === 'overview') setAccountPage(await adminApi.accounts({ page: 1, pageSize: 6, sortBy: 'createdAt', direction: 'desc' }));
      if (isAccountDirectory) {
        const role = accountRole && accountRole !== 'ALL' ? accountRole : undefined;
        setAccountPage(await adminApi.accounts({ role, status: params.get('status') || undefined, search: params.get('search') || undefined, sortBy: params.get('sortBy') || 'createdAt', direction: params.get('direction') || 'desc', page: pageNumber, pageSize }));
        setSearchText(params.get('search') || '');
      }
      if (isAccountDetail) setAccount(await adminApi.account(path.split('/')[3]));
      if (isCompanyDetail) setCompany(await adminApi.company(path.split('/')[3]));
      setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'The Admin workspace could not be loaded.'); }
    finally { setLoading(false); }
  }, [accountRole, isAccountDetail, isAccountDirectory, isCompanyDetail, pageNumber, params, path, view]);

  useEffect(() => {
    let active = true;
    authApi.me().then(({ user }) => {
      if (!active) return;
      if (user.role !== 'ADMIN') {
        const destination = workspacePathForRole(user.role);
        clearAccessToken(); navigate(destination ?? '/login', { replace: true });
        return;
      }
      void load();
    }).catch(() => { if (active) { clearAccessToken(); navigate('/login', { replace: true }); } });
    return () => { active = false; };
  }, [load, navigate]);

  async function review(target: AdminAccount, decision: 'APPROVE' | 'REJECT') {
    setBusyId(target.id); setError('');
    try { await adminApi.review(target.id, decision); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'The account could not be reviewed.'); }
    finally { setBusyId(''); }
  }

  function signOut() { clearAccessToken(); navigate('/login', { replace: true }); }
  function accountLink(role: string, status?: string) { return `/admin/accounts/${role.toLowerCase()}${status ? `?status=${status}` : ''}`; }
  function changePage(next: number) {
    const nextParams = new URLSearchParams(location.search); nextParams.set('page', String(next));
    navigate(`${path}?${nextParams}`);
  }
  function applySearch(event: FormEvent) {
    event.preventDefault(); const next = new URLSearchParams(location.search);
    if (searchText.trim()) next.set('search', searchText.trim()); else next.delete('search');
    next.delete('page'); navigate(`${path}${next.size ? `?${next}` : ''}`);
  }

  const pageTitle = isAccountDetail ? 'Account details' : view === 'requests' ? 'Pending requests' : view === 'companies' ? 'Company directory' : view === 'accounts' ? `${roleRoutes.find((entry) => entry.role === accountRole)?.label ?? 'Account'} directory` : 'Platform overview';

  return <div className="admin-shell">
    <aside className="admin-sidebar">
      <Link className="admin-brand" to="/admin"><span className="admin-brand-mark">H</span><span>HireFlow<small>ADMIN WORKSPACE</small></span></Link>
      <span className="admin-nav-caption">PLATFORM</span>
      <nav className="admin-nav" aria-label="Admin navigation">
        <NavLink to="/admin" end className={({ isActive }) => `admin-nav-link ${isActive ? 'active' : ''}`}><LayoutDashboard size={17} />Overview</NavLink>
        <NavLink to="/admin/requests" className={({ isActive }) => `admin-nav-link ${isActive ? 'active' : ''}`}><ShieldCheck size={17} />Pending requests{totals?.pendingRequests ? <span>{totals.pendingRequests}</span> : null}</NavLink>
        <span className="admin-nav-caption">ACCOUNTS</span>
        {roleRoutes.map(({ role, label }) => <NavLink key={role} to={accountLink(role)} className={({ isActive }) => `admin-nav-link ${isActive && view === 'accounts' && accountRole === role ? 'active' : ''}`}><UserRound size={17} />{label}</NavLink>)}
        <NavLink to="/admin/companies" className={({ isActive }) => `admin-nav-link ${isActive || isCompanyDetail ? 'active' : ''}`}><Building2 size={17} />Companies</NavLink>
      </nav>
      <div className="admin-sidebar-bottom"><button type="button" onClick={signOut}><LogOut size={16} />Log out</button></div>
    </aside>
    <main className="admin-main">
      <header className="admin-topbar"><span>Platform administration <span>/</span> {pageTitle}</span><button onClick={signOut}><LogOut size={15} />Log out</button></header>
      <div className="admin-content">
        <header className="admin-header"><div><span className="eyebrow">PLATFORM ADMINISTRATION</span><h1>{pageTitle === 'Platform overview' ? 'HireFlow oversight' : pageTitle}</h1><p>{view === 'overview' ? 'Review professional workspace requests and platform activity.' : view === 'accounts' ? 'Search and review registered accounts without exposing authentication data.' : view === 'companies' ? 'Inspect registered company workspaces and their member accounts.' : 'Review professional workspace requests awaiting a decision.'}</p></div></header>
        {error && <p className="admin-error" role="alert">{error}</p>}
        {loading && <p className="admin-loading" role="status">Loading platform data…</p>}
        {!loading && view === 'overview' && totals && <>
          <section className="admin-stat-grid" aria-label="Platform statistics">
            <StatLink to={accountLink('all')} label="Registered users" value={totals.totalUsers} icon={<Users size={17} />} />
            <StatLink to={accountLink('candidate')} label="Candidates" value={totals.candidates} icon={<UserRound size={17} />} />
            <StatLink to={accountLink('recruiter')} label="Recruiters" value={totals.recruiters} icon={<Users size={17} />} />
            <StatLink to={accountLink('interviewer')} label="Interviewers" value={totals.interviewers} icon={<ClipboardList size={17} />} />
            <StatLink to="/admin/requests" label="Pending requests" value={totals.pendingRequests} icon={<ShieldCheck size={17} />} />
            <StatLink to={accountLink('all', 'ACTIVE')} label="Active accounts" value={totals.approvedAccounts} icon={<Check size={17} />} />
            <StatLink to={accountLink('all', 'REJECTED')} label="Rejected requests" value={totals.rejectedAccounts} icon={<X size={17} />} />
            <StatLink to="/admin/companies" label="Companies" value={totals.companies} icon={<Building2 size={17} />} />
          </section>
          <section className="admin-section surface"><div className="admin-section-heading"><div><span className="eyebrow">ACTION REQUIRED</span><h2>Account requests</h2></div><Link to="/admin/requests" className="admin-count-pill">{pending.length} pending · View queue</Link></div>
            {pending.length ? <AccountRows accounts={pending.slice(0, 5)} busyId={busyId} review={review} /> : <p className="admin-empty">No Recruiter or Interviewer accounts are waiting for review.</p>}
          </section>
          <section className="admin-overview-bottom"><div className="admin-section surface"><div className="admin-section-heading"><div><span className="eyebrow">ACCOUNT DIRECTORY</span><h2>Recently registered</h2></div><Link to={accountLink('all')}>View accounts →</Link></div><AccountRows accounts={accountPage?.items ?? []} busyId={busyId} review={review} compact /></div>
            <div className="admin-section surface"><div className="admin-section-heading"><div><span className="eyebrow">ORGANISATIONS</span><h2>Registered companies</h2></div><Link to="/admin/companies">View all →</Link></div><CompanyRows companies={companies.slice(0, 6)} /></div></section>
        </>}
        {!loading && view === 'requests' && <section className="admin-section surface"><div className="admin-section-heading"><div><span className="eyebrow">REVIEW QUEUE</span><h2>Professional account requests</h2></div><span className="admin-count-pill">{pending.length} pending</span></div>{pending.length ? <AccountRows accounts={pending} busyId={busyId} review={review} /> : <p className="admin-empty">There are no pending Recruiter or Interviewer requests.</p>}</section>}
        {!loading && view === 'accounts' && <section className="admin-section surface"><div className="admin-section-heading"><div><span className="eyebrow">ACCOUNTS</span><h2>{pageTitle}</h2></div><span className="admin-count-pill">{accountPage?.total ?? 0} accounts</span></div>
          <form className="admin-filters" onSubmit={applySearch}><label className="admin-search"><Search size={16} /><input aria-label="Search name or email" placeholder="Search name or email" value={searchText} onChange={(event) => setSearchText(event.target.value)} /></label><select aria-label="Filter by status" value={params.get('status') ?? ''} onChange={(event) => { const next = new URLSearchParams(location.search); event.target.value ? next.set('status', event.target.value) : next.delete('status'); next.delete('page'); navigate(`${path}${next.size ? `?${next}` : ''}`); }}><option value="">All statuses</option><option value="PENDING">Pending</option><option value="ACTIVE">Active</option><option value="REJECTED">Rejected</option><option value="SUSPENDED">Suspended</option></select><select aria-label="Sort accounts" value={`${params.get('sortBy') || 'createdAt'}:${params.get('direction') || 'desc'}`} onChange={(event) => { const [sortBy, direction] = event.target.value.split(':'); const next = new URLSearchParams(location.search); next.set('sortBy', sortBy); next.set('direction', direction); next.delete('page'); navigate(`${path}?${next}`); }}><option value="createdAt:desc">Newest first</option><option value="createdAt:asc">Oldest first</option><option value="name:asc">Name A–Z</option><option value="name:desc">Name Z–A</option><option value="email:asc">Email A–Z</option><option value="status:asc">Status</option></select><button className="button button-primary">Search</button></form>
          <AccountTable accounts={accountPage?.items ?? []} />
          <div className="admin-pagination"><span>Page {accountPage?.page ?? 1} of {Math.max(1, accountPage?.pageCount ?? 1)} · {accountPage?.total ?? 0} total</span><div><button disabled={!accountPage || accountPage.page <= 1} onClick={() => changePage(pageNumber - 1)}><ChevronLeft size={16} />Previous</button><button disabled={!accountPage || accountPage.page >= accountPage.pageCount} onClick={() => changePage(pageNumber + 1)}>Next<ChevronRight size={16} /></button></div></div>
        </section>}
        {!loading && isAccountDetail && account && <section className="admin-detail-grid"><article className="admin-section surface"><span className="eyebrow">ACCOUNT RECORD</span><h2>{account.fullName || 'Name not provided'}</h2><DetailLine label="Email" value={account.email || 'Not provided'} /><DetailLine label="Role" value={roleLabel(account.role)} /><DetailLine label="Status" value={account.status} /><DetailLine label="Registered" value={new Date(account.createdAt).toLocaleString()} />{account.requestedCompanyName && <DetailLine label="Requested company" value={account.requestedCompanyName} />}{account.reviewedAt && <DetailLine label="Reviewed" value={new Date(account.reviewedAt).toLocaleString()} />}{account.reviewNote && <DetailLine label="Review note" value={account.reviewNote} />}{account.companies.length > 0 && <><h3>Associated companies</h3>{account.companies.map((item) => <p key={item.id}><Link to={`/admin/company/${item.id}`}>{item.name}</Link> · {roleLabel(item.membershipRole)}</p>)}</>}{account.status === 'PENDING' && ['RECRUITER', 'INTERVIEWER'].includes(account.role) && <div className="admin-actions"><button className="button button-primary" disabled={busyId === account.id} onClick={() => void review(account, 'APPROVE')}><Check size={15} />Approve</button><button className="button button-danger" disabled={busyId === account.id} onClick={() => void review(account, 'REJECT')}><X size={15} />Reject</button></div>}</article><p className="admin-privacy-note">Administrative account details exclude passwords, authentication tokens, candidate CVs and unrelated profile information.</p></section>}
        {!loading && isCompanyDetail && company && <section className="admin-detail-grid"><article className="admin-section surface"><span className="eyebrow">COMPANY RECORD</span><h2>{company.name}</h2><DetailLine label="Industry" value={company.industry || 'Not provided'} /><DetailLine label="Location" value={company.location || 'Not provided'} /><DetailLine label="Website" value={company.website || 'Not provided'} /><DetailLine label="Registered" value={new Date(company.createdAt).toLocaleString()} /><DetailLine label="Members" value={String(company.memberCount)} />{company.description && <DetailLine label="About" value={company.description} />}</article><article className="admin-section surface"><div className="admin-section-heading"><div><span className="eyebrow">ASSOCIATED ACCOUNTS</span><h2>Company members</h2></div></div>{company.members.map((member) => <Link className="admin-member-row" key={member.id} to={`/admin/account/${member.id}`}><strong>{member.fullName || 'Name not provided'}</strong><span>{member.email} · {roleLabel(member.role)} · {member.status}</span><small>{roleLabel(member.membershipRole)} · Joined {new Date(member.joinedAt).toLocaleDateString()}</small></Link>)}</article><p className="admin-privacy-note">HireFlow does not currently provide company verification or company approval actions.</p></section>}
        {!loading && view === 'companies' && !isCompanyDetail && <section className="admin-section surface"><div className="admin-section-heading"><div><span className="eyebrow">ORGANISATIONS</span><h2>Registered companies</h2></div><span className="admin-count-pill">{companies.length} companies</span></div><CompanyRows companies={companies} detailed /></section>}
      </div>
    </main>
  </div>;
}

function StatLink({ to, label, value, icon }: { to: string; label: string; value: number; icon: ReactNode }) {
  return <Link className="admin-stat-card" to={to}><span>{icon}</span><small>{label}</small><strong>{value}</strong></Link>;
}

function AccountRows({ accounts, busyId, review, compact = false }: { accounts: AdminAccount[]; busyId: string; review: (account: AdminAccount, decision: 'APPROVE' | 'REJECT') => Promise<void>; compact?: boolean }) {
  return <div className={`admin-table ${compact ? 'compact' : ''}`}>{accounts.map((account) => <article className="admin-account-row" key={account.id}><Link to={`/admin/account/${account.id}`}><strong>{account.fullName || 'Name not provided'}</strong><span>{account.email || 'Email not provided'} · {roleLabel(account.role)}</span>{account.requestedCompanyName && <span>Requested company: {account.requestedCompanyName}</span>}<small>Registered {new Date(account.createdAt).toLocaleString()}</small></Link><div className="admin-actions">{account.status === 'PENDING' && ['RECRUITER', 'INTERVIEWER'].includes(account.role) ? <><button className="button button-primary" disabled={busyId === account.id} onClick={() => void review(account, 'APPROVE')}><Check size={15} />Approve</button><button className="button button-danger" disabled={busyId === account.id} onClick={() => void review(account, 'REJECT')}><X size={15} />Reject</button></> : <span className={`admin-status status-${account.status.toLowerCase()}`}>{account.status}</span>}</div></article>)}</div>;
}

function AccountTable({ accounts }: { accounts: AdminAccount[] }) {
  return <div className="admin-account-table-wrap"><table className="admin-account-table"><thead><tr><th>Account</th><th>Role</th><th>Company</th><th>Registered</th><th>Status</th><th>Details</th></tr></thead><tbody>{accounts.map((account) => <tr key={account.id}><td><strong>{account.fullName || 'Name not provided'}</strong><small>{account.email || 'Email not provided'}</small></td><td>{roleLabel(account.role)}</td><td>{account.companyNames || account.requestedCompanyName || '—'}</td><td>{new Date(account.createdAt).toLocaleDateString()}</td><td><span className={`admin-status status-${account.status.toLowerCase()}`}>{account.status}</span></td><td><Link to={`/admin/account/${account.id}`}>Open record</Link></td></tr>)}</tbody></table>{accounts.length === 0 && <p className="admin-empty">No accounts match these filters.</p>}</div>;
}

function CompanyRows({ companies, detailed = false }: { companies: AdminCompany[]; detailed?: boolean }) {
  return companies.length ? <div className="admin-company-list">{companies.map((company) => <Link className="admin-company-row" key={company.id} to={`/admin/company/${company.id}`}><span className="admin-company-mark"><Building2 size={17} /></span><span><strong>{company.name}</strong><small>{company.ownerName || 'No owner'}{company.ownerEmail ? ` · ${company.ownerEmail}` : ''}</small><small>{[company.industry, company.location].filter(Boolean).join(' · ') || 'Company details not provided'}</small></span>{detailed && <span className="admin-company-count">{company.memberCount ?? 0} members</span>}</Link>)}</div> : <p className="admin-empty">No companies are registered yet.</p>;
}

function DetailLine({ label, value }: { label: string; value: string }) { return <p className="admin-detail-line"><strong>{label}</strong><span>{value}</span></p>; }
