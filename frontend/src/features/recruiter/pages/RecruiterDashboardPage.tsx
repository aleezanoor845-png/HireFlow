import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, BriefcaseBusiness, Building2, CalendarDays, Clock3, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { recruiterApi, type Company } from '../services/api';
import { formatInterviewDateTime } from '../../../utils/interview-time';

export function RecruiterDashboardPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [totals, setTotals] = useState({ companies: 0, jobs: 0, publishedJobs: 0, applications: 0, awaitingReview: 0, shortlisted: 0, upcomingInterviews: 0 });
  const [recentApplications, setRecentApplications] = useState<Awaited<ReturnType<typeof recruiterApi.dashboard>>['recentApplications']>([]);
  const [activeJobs, setActiveJobs] = useState<Awaited<ReturnType<typeof recruiterApi.dashboard>>['activeJobs']>([]);
  const [upcomingInterviews, setUpcomingInterviews] = useState<Awaited<ReturnType<typeof recruiterApi.dashboard>>['upcomingInterviews']>([]);
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const result = await recruiterApi.dashboard();
      setCompanies(result.companies);
      setTotals(result.totals);
      setRecentApplications(result.recentApplications);
      setActiveJobs(result.activeJobs);
      setUpcomingInterviews(result.upcomingInterviews);
      setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Recruiter workspace could not be loaded.'); }
    finally { setLoading(false); }
  }

  useEffect(() => { void load(); }, []);

  async function createCompany(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await recruiterApi.createCompany({ name });
      setName('');
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Company could not be created.'); }
    finally { setSaving(false); }
  }

  return <div className="recruiter-page">
    <section className="recruiter-hero">
      <div><span className="eyebrow">HIRE WITH INTENTION</span><h1>Your team, in motion.</h1><p>Bring each company, open role, and candidate conversation into focus.</p></div>
      <div className="recruiter-hero-art"><img src="/assets/hireflow-orca.png" alt="HireFlow orca" /><span>Build a stronger team.</span></div>
    </section>
    {error && <div className="recruiter-error" role="alert">{error}</div>}
    <section className="recruiter-stat-grid" aria-label="Recruiter overview">
      <article><span><Building2 size={18} /></span><small>Companies</small><strong>{totals.companies}</strong></article>
      <article><span><BriefcaseBusiness size={18} /></span><small>Open roles</small><strong>{totals.publishedJobs}</strong><em>{totals.jobs} total roles</em></article>
      <article><span><UsersRound size={18} /></span><small>Applications in progress</small><strong>{totals.applications}</strong></article>
      <article><span><Clock3 size={18} /></span><small>Awaiting review</small><strong>{totals.awaitingReview}</strong></article>
      <article><span><CalendarDays size={18} /></span><small>Upcoming interviews</small><strong>{totals.upcomingInterviews}</strong><em>{totals.shortlisted} shortlisted</em></article>
    </section>
    <section className="recruiter-recent-applications surface"><div className="recruiter-section-heading"><div><span className="eyebrow">LATEST CANDIDATE ACTIVITY</span><h2>Recent applications</h2></div><span>{recentApplications.length} recent</span></div>{loading ? <p className="recruiter-muted">Loading recent activity…</p> : recentApplications.length ? <div className="recruiter-recent-list">{recentApplications.map((application) => <article key={application.id}><div><strong>{application.candidateName || 'Candidate'}</strong><span>{application.jobTitle} · {application.companyName}</span></div><span className={`job-status status-${application.status.toLowerCase()}`}>{application.status.replaceAll('_', ' ')}</span><time>{new Date(application.submittedAt).toLocaleDateString()}</time></article>)}</div> : <p className="recruiter-muted">Applications will appear here when candidates apply to your roles.</p>}</section>
    <div className="recruiter-dashboard-columns">
      <section className="recruiter-recent-applications surface"><div className="recruiter-section-heading"><div><span className="eyebrow">CURRENT OPPORTUNITIES</span><h2>Active job postings</h2></div></div>{activeJobs.length ? <div className="recruiter-recent-list">{activeJobs.map((job) => <article key={job.id}><div><strong>{job.title}</strong><span>{job.companyName} · {job.location} · {job.applicationCount} applications</span></div><Link to={`/recruiter/companies/${job.companyId}/applications?jobId=${job.id}`}>Review applicants <ArrowRight size={14} /></Link></article>)}</div> : <p className="recruiter-muted">Published roles will appear here.</p>}</section>
      <section className="recruiter-recent-applications surface"><div className="recruiter-section-heading"><div><span className="eyebrow">NEXT CONVERSATIONS</span><h2>Upcoming interviews</h2></div></div>{upcomingInterviews.length ? <div className="recruiter-recent-list">{upcomingInterviews.map((interview) => <article key={interview.id}><div><strong>{interview.candidateName || 'Candidate'} · {interview.jobTitle}</strong><span>{interview.companyName} · {formatInterviewDateTime(interview.startsAt)} · {interview.durationMinutes} min</span></div><Link to={`/recruiter/companies/${interview.companyId}/interviews`}>Open schedule <ArrowRight size={14} /></Link></article>)}</div> : <p className="recruiter-muted">Scheduled upcoming interviews will appear here.</p>}</section>
    </div>
    <section className="recruiter-section-heading"><div><span className="eyebrow">YOUR ORGANISATIONS</span><h2>Company workspaces</h2></div><span>{companies.length} {companies.length === 1 ? 'company' : 'companies'}</span></section>
    {loading ? <p className="recruiter-muted">Loading company workspaces…</p> : companies.length ? <div className="recruiter-company-grid">{companies.map((company) => <article className="recruiter-company-card surface" key={company.id}><div className="recruiter-company-card-heading"><div className="recruiter-company-mark">{company.name.slice(0, 1).toUpperCase()}</div><span className="eyebrow">{company.membershipRole.replace('_', ' ')}</span></div><h3>{company.name}</h3><p>{company.industry || company.location || 'Company workspace'}</p><div className="recruiter-company-metrics"><span>{company.publishedCount} published</span><span>{company.applicationCount} active applicants</span></div><Link className="recruiter-link" to={`/recruiter/companies/${company.id}`}>Open workspace <ArrowRight size={15} /></Link></article>)}</div> : <section className="recruiter-empty surface"><div className="recruiter-empty-icon"><Building2 size={22} /></div><h3>Start with your company</h3><p>Create a company workspace to publish roles and review applicants with your team.</p></section>}
    <form className="recruiter-create-company surface" onSubmit={(event) => void createCompany(event)}><div><span className="eyebrow">NEW WORKSPACE</span><h3>Add a company</h3><p>You’ll be its owner and can manage the company profile and roles.</p></div><label><span className="sr-only">Company name</span><input required minLength={2} maxLength={160} value={name} onChange={(event) => setName(event.target.value)} placeholder="Company name" /></label><button className="button button-primary" disabled={saving || !name.trim()}>{saving ? 'Creating…' : 'Create workspace'} <ArrowRight size={15} /></button></form>
  </div>;
}
