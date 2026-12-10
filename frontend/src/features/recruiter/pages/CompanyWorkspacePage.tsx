import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, BriefcaseBusiness, CalendarDays, UsersRound } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { recruiterApi, type Company, type Job, type Skill } from '../services/api';

const industryOptions = ['Advertising', 'Agriculture', 'Automotive', 'Banking & Finance', 'Construction', 'Consumer Goods', 'Education', 'Energy', 'Healthcare', 'Hospitality', 'Information Technology', 'Legal', 'Manufacturing', 'Media', 'Pharmaceuticals', 'Retail', 'Skincare & Beauty', 'Telecommunications', 'Transportation', 'Other'];

function localCalendarDate() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

export function CompanyWorkspacePage() {
  const { companyId = '' } = useParams();
  const [company, setCompany] = useState<Company | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [showClosedRoles, setShowClosedRoles] = useState(false);
  const [saving, setSaving] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [updatingJobId, setUpdatingJobId] = useState('');
  const [industry, setIndustry] = useState('');
  const [customIndustry, setCustomIndustry] = useState(false);
  const [website, setWebsite] = useState('');
  const [companyLocation, setCompanyLocation] = useState('');
  const [companyDescription, setCompanyDescription] = useState('');
  const [editingJobId, setEditingJobId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [employmentType, setEmploymentType] = useState('FULL_TIME');
  const [workMode, setWorkMode] = useState('HYBRID');
  const [deadline, setDeadline] = useState('');
  const [requiredSkillIds, setRequiredSkillIds] = useState<string[]>([]);

  async function load() {
    try {
      const [companyResult, jobsResult, skillsResult] = await Promise.all([recruiterApi.company(companyId), recruiterApi.jobs(companyId), recruiterApi.skills()]);
      setCompany(companyResult);
      setIndustry(companyResult.industry ?? '');
      setCustomIndustry(Boolean(companyResult.industry && !industryOptions.includes(companyResult.industry)));
      setWebsite(companyResult.website ?? '');
      setCompanyLocation(companyResult.location ?? '');
      setCompanyDescription(companyResult.description ?? '');
      setJobs(jobsResult);
      setSkills(skillsResult);
      setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Company workspace could not be loaded.'); }
  }

  useEffect(() => { void load(); }, [companyId]);

  async function createJob(event: FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    const todayValue = localCalendarDate();
    const letters = (value: string) => (value.match(/\p{L}/gu) ?? []).length;
    if (letters(title.trim()) < 3 || !/^[\p{L}\p{M}\p{N} .&/+()'’\-]+$/u.test(title.trim()) || /(.)\1{3,}/iu.test(title.trim())) nextErrors.title = 'Use a clear role title with at least three letters and standard punctuation.';
    if (letters(location.trim()) < 3 || !/^[\p{L}\p{M}\p{N} .,'’()/-]+$/u.test(location.trim())) nextErrors.location = 'Enter a city, region, or country with at least three letters.';
    if (description.trim().length < 40 || letters(description) < 12 || /(.)\1{8,}/u.test(description.trim())) nextErrors.description = 'Add at least 40 characters of meaningful role detail.';
    if (deadline && deadline < todayValue) nextErrors.deadline = 'Application deadline must be today or a future date.';
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setSaving(true);
    setError('');
    try {
      const data = { title, description, location, employmentType, workMode, deadline: deadline || (editingJobId ? null : undefined), requiredSkillIds };
      if (editingJobId) await recruiterApi.updateJob(companyId, editingJobId, data);
      else await recruiterApi.createJob(companyId, data);
      setTitle(''); setDescription(''); setLocation(''); setDeadline(''); setRequiredSkillIds([]);
      setEditingJobId('');
      await load();
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Job could not be saved.';
      const target = /title/i.test(message) ? 'title' : /location|city|region|country/i.test(message) ? 'location' : /deadline/i.test(message) ? 'deadline' : /description|meaningful detail/i.test(message) ? 'description' : '';
      if (target) setFieldErrors((current) => ({ ...current, [target]: message }));
      else setError(message);
    }
    finally { setSaving(false); }
  }

  async function saveCompanyProfile(event: FormEvent) {
    event.preventDefault();
    const nextErrors: Record<string, string> = {};
    const letters = (value: string) => (value.match(/\p{L}/gu) ?? []).length;
    if (letters(company?.name ?? '') < 2 || !/^[\p{L}\p{M}\p{N} .&,'’()\-]+$/u.test(company?.name ?? '')) nextErrors.companyName = 'Enter a company name with at least two letters or numbers.';
    if (customIndustry && (industry.trim().length < 2 || !/^[\p{L}\p{M}\p{N} &,'’()./-]+$/u.test(industry.trim()))) nextErrors.industry = 'Enter an industry using letters and standard punctuation.';
    if (website.trim()) {
      try { if (!['http:', 'https:'].includes(new URL(/^https?:\/\//i.test(website.trim()) ? website.trim() : `https://${website.trim()}`).protocol)) nextErrors.website = 'Enter a valid http or https website address.'; }
      catch { nextErrors.website = 'Enter a valid website address.'; }
    }
    if (companyLocation.trim() && (letters(companyLocation) < 3 || !/^[\p{L}\p{M}\p{N} .,'’()/-]+$/u.test(companyLocation.trim()))) nextErrors.companyLocation = 'Enter a city, region, or country with at least three letters.';
    if (companyDescription.trim() && (companyDescription.trim().length < 40 || letters(companyDescription) < 12 || /(.)\1{8,}/u.test(companyDescription.trim()))) nextErrors.companyDescription = 'Add at least 40 characters of meaningful company information.';
    setFieldErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setProfileSaving(true);
    setError('');
    try {
      const updated = await recruiterApi.updateCompany(companyId, { name: company?.name, industry, website, location: companyLocation, description: companyDescription });
      setCompany(updated);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : 'Company profile could not be saved.';
      const target = /company name/i.test(message) ? 'companyName' : /location|city|region|country/i.test(message) ? 'companyLocation' : /description|company/i.test(message) ? 'companyDescription' : '';
      if (target) setFieldErrors((current) => ({ ...current, [target]: message }));
      else setError(message);
    }
    finally { setProfileSaving(false); }
  }

  function beginEdit(job: Job) {
    setEditingJobId(job.id);
    setTitle(job.title);
    setDescription(job.description);
    setLocation(job.location);
    setEmploymentType(job.employmentType);
    setWorkMode(job.workMode);
    setDeadline(job.deadline?.slice(0, 10) ?? '');
    setRequiredSkillIds(job.requiredSkills.map((skill) => skill.id));
  }

  async function changeStatus(job: Job) {
    const status = job.status === 'DRAFT' ? 'PUBLISHED' : job.status === 'PUBLISHED' ? 'CLOSED' : 'CLOSED';
    setUpdatingJobId(job.id);
    try { await recruiterApi.updateJob(companyId, job.id, { status }); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Job status could not be updated.'); }
    finally { setUpdatingJobId(''); }
  }

  async function deleteJob(job: Job) {
    setUpdatingJobId(job.id);
    setError('');
    try { await recruiterApi.deleteJob(companyId, job.id); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Role could not be deleted.'); }
    finally { setUpdatingJobId(''); }
  }

  if (error && !company) return <div className="recruiter-error" role="alert">{error}</div>;
  if (!company) return <p className="recruiter-muted">Loading company workspace…</p>;

  return <div className="recruiter-page">
    <Link className="recruiter-back-link" to="/recruiter"><ArrowLeft size={15} /> All company workspaces</Link>
    {error && <div className="recruiter-error" role="alert">{error}</div>}
    <section className="company-hero"><div className="recruiter-company-mark large">{company.name.slice(0, 1).toUpperCase()}</div><div><span className="eyebrow">{company.industry || 'COMPANY WORKSPACE'}</span><h1>{company.name}</h1><p>{company.location || 'Add a location to your company profile.'}</p></div><div className="company-hero-actions"><Link className="button button-secondary" to={`/recruiter/companies/${company.id}/applications`}>Review applicants <UsersRound size={16} /></Link><Link className="button button-primary" to={`/recruiter/companies/${company.id}/interviews`}>Interviews <CalendarDays size={16} /></Link></div></section>
    <details className="company-profile-editor surface"><summary><span className="company-profile-summary-copy"><span className="eyebrow">COMPANY PROFILE</span><strong>Review your public details</strong></span><span className="company-profile-summary-action">Edit company profile</span></summary><form noValidate className="recruiter-form recruiter-job-form" onSubmit={(event) => void saveCompanyProfile(event)}><label>Company name<input required minLength={2} maxLength={160} aria-invalid={Boolean(fieldErrors.companyName)} aria-describedby="company-name-error" value={company.name} onChange={(event) => setCompany({ ...company, name: event.target.value })} />{fieldErrors.companyName && <small className="field-error" id="company-name-error" role="alert">{fieldErrors.companyName}</small>}</label><label>Industry<select value={customIndustry ? 'Other' : industry} onChange={(event) => { setCustomIndustry(event.target.value === 'Other'); if (event.target.value !== 'Other') setIndustry(event.target.value); else if (!customIndustry) setIndustry(''); }}><option value="">Choose an industry</option>{industry && !industryOptions.includes(industry) && <option value={industry}>{industry}</option>}{industryOptions.map((option) => <option key={option} value={option}>{option}</option>)}</select></label>{customIndustry && <label>Custom industry<input required minLength={2} maxLength={120} aria-invalid={Boolean(fieldErrors.industry)} aria-describedby="industry-error" value={industry} onChange={(event) => setIndustry(event.target.value)} placeholder="Enter your industry" />{fieldErrors.industry && <small className="field-error" id="industry-error" role="alert">{fieldErrors.industry}</small>}</label>}<label>Website<input type="url" maxLength={400} aria-invalid={Boolean(fieldErrors.website)} aria-describedby="website-error" value={website} onChange={(event) => setWebsite(event.target.value)} placeholder="https://example.com" />{fieldErrors.website && <small className="field-error" id="website-error" role="alert">{fieldErrors.website}</small>}</label><label>Location<input maxLength={160} aria-invalid={Boolean(fieldErrors.companyLocation)} aria-describedby="company-location-error" value={companyLocation} onChange={(event) => setCompanyLocation(event.target.value)} placeholder="City, region or country" />{fieldErrors.companyLocation && <small className="field-error" id="company-location-error" role="alert">{fieldErrors.companyLocation}</small>}</label><label className="recruiter-wide-field">About the company<textarea rows={4} maxLength={5000} aria-invalid={Boolean(fieldErrors.companyDescription)} aria-describedby="company-description-error" value={companyDescription} onChange={(event) => setCompanyDescription(event.target.value)} placeholder="Share what your company does and what makes the team distinctive." />{fieldErrors.companyDescription && <small className="field-error" id="company-description-error" role="alert">{fieldErrors.companyDescription}</small>}</label><div className="recruiter-wide-field recruiter-submit-row"><span>Company changes are visible in published roles.</span><button className="button button-primary" disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save profile'}</button></div></form></details>
    <section className="recruiter-section-heading"><div><span className="eyebrow">OPPORTUNITIES</span><h2>Roles at {company.name}</h2></div><span>{jobs.filter((job) => showClosedRoles || job.status !== 'CLOSED').length} roles</span></section>
    {jobs.some((job) => job.status === 'CLOSED') && <label className="closed-role-toggle"><input type="checkbox" checked={showClosedRoles} onChange={(event) => setShowClosedRoles(event.target.checked)} />Show closed roles</label>}
    {jobs.filter((job) => showClosedRoles || job.status !== 'CLOSED').length ? <div className="recruiter-job-list">{jobs.filter((job) => showClosedRoles || job.status !== 'CLOSED').map((job) => <article className="recruiter-job-row surface" key={job.id}><div><span className={`job-status status-${job.status.toLowerCase()}`}>{job.status.replace('_', ' ')}</span><h3>{job.title}</h3><p>{job.location} · {job.workMode.replace('_', ' ')} · {job.employmentType.replace('_', ' ')}</p><div className="recruiter-skill-list">{job.requiredSkills.map((skill) => <span key={skill.id}>{skill.name}</span>)}</div></div><div className="recruiter-job-actions"><Link to={`/recruiter/companies/${company.id}/applications?jobId=${job.id}`}>Applicants <ArrowRight size={14} /></Link>{job.status !== 'CLOSED' && <button className="button button-secondary" disabled={updatingJobId === job.id} onClick={() => beginEdit(job)}>Edit</button>}<button className="button button-secondary" disabled={job.status === 'CLOSED' || updatingJobId === job.id} onClick={() => void changeStatus(job)}>{updatingJobId === job.id ? 'Updating…' : job.status === 'DRAFT' ? 'Publish role' : job.status === 'PUBLISHED' ? 'Close role' : 'Closed'}</button>{job.status === 'CLOSED' && <button className="button button-secondary" disabled={updatingJobId === job.id} onClick={() => void deleteJob(job)}>{updatingJobId === job.id ? 'Deleting…' : 'Delete role'}</button>}</div></article>)}</div> : <div className="recruiter-empty surface"><BriefcaseBusiness size={22} /><h3>{jobs.length ? 'No active roles' : 'No roles yet'}</h3><p>{jobs.length ? 'Closed roles are hidden. Turn on “Show closed roles” to review or delete them.' : 'Start with a clear role description and the skills the team needs.'}</p></div>}
    <section className="recruiter-form-panel surface"><div className="recruiter-section-heading"><div><span className="eyebrow">{editingJobId ? 'EDIT OPPORTUNITY' : 'CREATE AN OPPORTUNITY'}</span><h2>{editingJobId ? 'Update role draft' : 'Draft a role'}</h2></div><span>New roles start as drafts</span></div>
      <form noValidate className="recruiter-form recruiter-job-form" onSubmit={(event) => void createJob(event)}>
        <label>Role title<input required minLength={3} maxLength={160} aria-invalid={Boolean(fieldErrors.title)} aria-describedby="job-title-error" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Product Designer" />{fieldErrors.title && <small className="field-error" id="job-title-error" role="alert">{fieldErrors.title}</small>}</label>
        <label>Location<input required minLength={2} maxLength={160} aria-invalid={Boolean(fieldErrors.location)} aria-describedby="job-location-error" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="City, country or remote region" />{fieldErrors.location && <small className="field-error" id="job-location-error" role="alert">{fieldErrors.location}</small>}</label>
        <label>Work mode<select value={workMode} onChange={(event) => setWorkMode(event.target.value)}><option value="REMOTE">Remote</option><option value="HYBRID">Hybrid</option><option value="ON_SITE">On-site</option></select></label>
        <label>Employment type<select value={employmentType} onChange={(event) => setEmploymentType(event.target.value)}><option value="FULL_TIME">Full-time</option><option value="PART_TIME">Part-time</option><option value="CONTRACT">Contract</option><option value="INTERNSHIP">Internship</option></select></label>
        <label className="recruiter-wide-field">Role description<textarea required minLength={40} maxLength={12000} rows={6} aria-invalid={Boolean(fieldErrors.description)} aria-describedby="job-description-error" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe the work, team, and what a successful candidate will contribute." />{fieldErrors.description && <small className="field-error" id="job-description-error" role="alert">{fieldErrors.description}</small>}</label>
        <label>Application deadline<input type="date" min={localCalendarDate()} aria-invalid={Boolean(fieldErrors.deadline)} aria-describedby="job-deadline-error" value={deadline} onChange={(event) => setDeadline(event.target.value)} />{fieldErrors.deadline && <small className="field-error" id="job-deadline-error" role="alert">{fieldErrors.deadline}</small>}</label>
        <fieldset className="recruiter-wide-field"><legend>Skills for this role</legend><div className="recruiter-skill-picker">{skills.map((skill) => <label key={skill.id}><input type="checkbox" checked={requiredSkillIds.includes(skill.id)} onChange={(event) => setRequiredSkillIds((current) => event.target.checked ? [...current, skill.id] : current.filter((id) => id !== skill.id))} />{skill.name}</label>)}</div></fieldset>
        <div className="recruiter-wide-field recruiter-submit-row"><span>Publish after reviewing the draft.</span><div>{editingJobId && <button type="button" className="button button-secondary" onClick={() => { setEditingJobId(''); setTitle(''); setDescription(''); setLocation(''); setDeadline(''); setRequiredSkillIds([]); }}>Cancel edit</button>}<button className="button button-primary" disabled={saving}>{saving ? 'Saving…' : editingJobId ? 'Save changes' : 'Save draft'} <ArrowRight size={15} /></button></div></div>
      </form>
    </section>
  </div>;
}
