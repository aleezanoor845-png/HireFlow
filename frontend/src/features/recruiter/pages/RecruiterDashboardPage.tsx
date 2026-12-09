import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, BriefcaseBusiness, Building2, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { recruiterApi, type Company } from '../services/api';

export function RecruiterDashboardPage() {
  const [companies, setCompanies] = useState<Company[]>([]);
  const [totals, setTotals] = useState({ companies: 0, jobs: 0, publishedJobs: 0, applications: 0 });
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
    </section>
    <section className="recruiter-section-heading"><div><span className="eyebrow">YOUR ORGANISATIONS</span><h2>Company workspaces</h2></div><span>{companies.length} {companies.length === 1 ? 'company' : 'companies'}</span></section>
    {loading ? <p className="recruiter-muted">Loading company workspaces…</p> : companies.length ? <div className="recruiter-company-grid">{companies.map((company) => <article className="recruiter-company-card surface" key={company.id}><div className="recruiter-company-card-heading"><div className="recruiter-company-mark">{company.name.slice(0, 1).toUpperCase()}</div><span className="eyebrow">{company.membershipRole.replace('_', ' ')}</span></div><h3>{company.name}</h3><p>{company.industry || company.location || 'Company workspace'}</p><div className="recruiter-company-metrics"><span>{company.publishedCount} published</span><span>{company.applicationCount} active applicants</span></div><Link className="recruiter-link" to={`/recruiter/companies/${company.id}`}>Open workspace <ArrowRight size={15} /></Link></article>)}</div> : <section className="recruiter-empty surface"><div className="recruiter-empty-icon"><Building2 size={22} /></div><h3>Start with your company</h3><p>Create a company workspace to publish roles and review applicants with your team.</p></section>}
    <form className="recruiter-create-company surface" onSubmit={(event) => void createCompany(event)}><div><span className="eyebrow">NEW WORKSPACE</span><h3>Add a company</h3><p>You’ll be its owner and can manage the company profile and roles.</p></div><label><span className="sr-only">Company name</span><input required minLength={2} maxLength={160} value={name} onChange={(event) => setName(event.target.value)} placeholder="Company name" /></label><button className="button button-primary" disabled={saving || !name.trim()}>{saving ? 'Creating…' : 'Create workspace'} <ArrowRight size={15} /></button></form>
  </div>;
}
