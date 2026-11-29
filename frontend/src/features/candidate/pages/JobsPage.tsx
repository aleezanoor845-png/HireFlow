import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, ListFilter, Search, SlidersHorizontal } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { EmptyState, JobCard, LoadingState, Notice, PageHeading } from '../components/Ui';
import { AutocompleteField, type AutocompleteSuggestion } from '../components/AutocompleteField';
import { candidateApi } from '../services/api';
import type { Job } from '../types';

export function JobsPage() {
  const [jobs, setJobs] = useState<Job[]>([]); const [total, setTotal] = useState(0); const [search, setSearch] = useState(''); const [location, setLocation] = useState(''); const [workMode, setWorkMode] = useState(''); const [employmentType, setEmploymentType] = useState(''); const [sort, setSort] = useState('newest'); const [page, setPage] = useState(1); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const navigate = useNavigate(); const [searchParams] = useSearchParams();
  const [suggestionJobs, setSuggestionJobs] = useState<Job[]>([]);
  const [catalogSkills, setCatalogSkills] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    Promise.allSettled([
      candidateApi.jobs(new URLSearchParams({ page: '1', limit: '50', sort: 'newest' })),
      candidateApi.skillCatalog(),
    ]).then(([jobResult, skillResult]) => {
      if (!alive) return;
      if (jobResult.status === 'fulfilled') setSuggestionJobs(jobResult.value.items);
      if (skillResult.status === 'fulfilled') setCatalogSkills(skillResult.value.map((skill) => skill.name));
    });
    return () => { alive = false; };
  }, []);
  const searchSuggestions = useMemo<AutocompleteSuggestion[]>(() => [
    ...suggestionJobs.map((job) => ({ value: job.title, description: 'Open role' })),
    ...suggestionJobs.map((job) => ({ value: job.companyName, description: 'Company in open roles' })),
    ...Array.from(new Set([...suggestionJobs.flatMap((job) => job.requiredSkills), ...catalogSkills]), (skill) => ({ value: skill, description: 'Skill' })),
  ], [catalogSkills, suggestionJobs]);
  const locationSuggestions = useMemo<AutocompleteSuggestion[]>(() => [...new Set(suggestionJobs.map((job) => job.location.trim()).filter(Boolean))]
    .map((value) => ({ value, description: 'Location in open roles' })), [suggestionJobs]);
  async function loadJobs(nextPage = page, filters = { search, location, workMode, employmentType, sort }) {
    setLoading(true); setError(''); const query = new URLSearchParams({ page: String(nextPage), limit: '9', sort });
    if (filters.search.trim()) query.set('search', filters.search.trim()); if (filters.location.trim()) query.set('location', filters.location.trim()); if (filters.workMode) query.set('workMode', filters.workMode); if (filters.employmentType) query.set('employmentType', filters.employmentType);
    try { const result = await candidateApi.jobs(query); setJobs(result.items); setTotal(result.total); setPage(nextPage); } catch (reason) { setError((reason as Error).message); } finally { setLoading(false); }
  }
  const searchFromUrl = searchParams.get('search') ?? '';
  useEffect(() => {
    setSearch(searchFromUrl);
    void loadJobs(1, { search: searchFromUrl, location: '', workMode: '', employmentType: '', sort: 'newest' });
  }, [searchFromUrl]);
  function submit(event: FormEvent) { event.preventDefault(); void loadJobs(1); }
  return <div className="jobs-page"><PageHeading eyebrow="Find your next current" title="Find jobs" subtitle="Browse published vacancies and discover where your skills could take you." />
    <form className="job-search-panel" onSubmit={submit}><AutocompleteField id="role-search" className="search-field" icon={<Search size={18} />} label="Search role, company, or skill" suggestions={searchSuggestions} value={search} onChange={setSearch} placeholder="Role, company, or skill" /><AutocompleteField id="location-search" className="search-field location-search" icon={<span className="location-pin">⌖</span>} label="Filter by location" suggestions={locationSuggestions} value={location} onChange={setLocation} placeholder="City or region" /><button className="button button-primary" type="submit"><Search size={16} />Search roles</button></form>
    <p className="search-source-note">Suggestions mirror the role listings and skill catalog currently available to this workspace.</p>
    <div className="job-list-toolbar"><div className="result-count"><span className="toolbar-icon"><ListFilter size={16} /></span><strong>{total}</strong> open roles <span className="toolbar-divider">·</span> Find a thoughtful fit</div><div className="filters-inline"><label><SlidersHorizontal size={15} /><span className="sr-only">Work mode</span><select value={workMode} onChange={(e) => setWorkMode(e.target.value)}><option value="">Any work mode</option><option>Remote</option><option>Hybrid</option><option>On-site</option></select></label><label><span className="sr-only">Employment type</span><select value={employmentType} onChange={(e) => setEmploymentType(e.target.value)}><option value="">Any schedule</option><option>Full-time</option><option>Part-time</option><option>Contract</option><option>Internship</option></select></label><label><span className="sr-only">Sort jobs</span><select value={sort} onChange={(e) => setSort(e.target.value)}><option value="newest">Newest first</option><option value="deadline">Closing soon</option></select></label><button className="apply-filters" onClick={() => void loadJobs(1)}>Apply filters</button></div></div>
    {error && <Notice tone="error">{error}</Notice>}{loading ? <LoadingState label="Looking through open roles…" /> : jobs.length ? <><div className="job-card-grid">{jobs.map((job) => <JobCard key={job.id} job={job} onOpen={() => navigate(`/jobs/${job.id}`)} />)}</div><div className="pagination"><span>Showing {Math.min((page - 1) * 9 + 1, total)}–{Math.min(page * 9, total)} of {total}</span><div><button className="button button-secondary" disabled={page <= 1} onClick={() => void loadJobs(page - 1)}>Previous</button><button className="button button-secondary" disabled={page * 9 >= total} onClick={() => void loadJobs(page + 1)}>Next <ArrowRight size={14} /></button></div></div></> : !error && <EmptyState title="No roles match those filters" body="Try a broader search or clear a filter to see more opportunities." action={<button className="button button-secondary" onClick={() => { const cleared = { search: '', location: '', workMode: '', employmentType: '', sort: 'newest' }; setSearch(''); setLocation(''); setWorkMode(''); setEmploymentType(''); setSort('newest'); if (searchFromUrl) navigate('/jobs', { replace: true }); else void loadJobs(1, cleared); }}>Clear filters</button>} />}
  </div>;
}
