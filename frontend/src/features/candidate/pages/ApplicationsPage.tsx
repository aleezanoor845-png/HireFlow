import { useEffect, useState } from 'react';
import { ArrowRight, BriefcaseBusiness, Filter } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ApplicationRow, EmptyState, LoadingState, Notice, PageHeading } from '../components/Ui';
import { candidateApi } from '../services/api';
import type { CandidateApplication } from '../types';

export function ApplicationsPage() {
  const [items, setItems] = useState<CandidateApplication[]>([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [filter, setFilter] = useState('All');
  useEffect(() => { let alive = true; candidateApi.applications().then((value) => alive && setItems(value)).catch((reason: Error) => alive && setError(reason.message)).finally(() => alive && setLoading(false)); return () => { alive = false; }; }, []);
  const visible = filter === 'All' ? items : items.filter((item) => item.status.toLowerCase().includes(filter.toLowerCase()));
  const activeCount = items.filter((item) => !['hired', 'rejected', 'withdrawn'].includes(item.status.toLowerCase())).length;
  return <div className="applications-page"><PageHeading eyebrow="Your progress, made visible" title="My applications" subtitle="Follow each opportunity from your first hello to the next step." action={<Link className="button button-primary" to="/jobs">Find more roles <ArrowRight size={15} /></Link>} />
    <section className="application-overview"><div className="application-overview-main"><span className="eyebrow">YOUR APPLICATION CURRENT</span><h2>{activeCount} opportunities are still in motion</h2><p>We’ll keep each update and stage change in one clear timeline.</p></div><div className="overview-count"><strong>{String(items.length).padStart(2, '0')}</strong><span>submitted</span></div><div className="overview-wave"><i /><i /><i /></div></section>
    <div className="application-list-head"><div><span className="eyebrow">APPLICATIONS</span><h2>Your opportunities</h2></div><label className="application-filter"><Filter size={15} /><span className="sr-only">Filter applications by stage</span><select value={filter} onChange={(e) => setFilter(e.target.value)}><option>All</option><option>Applied</option><option>Review</option><option>Interview</option><option>Hired</option><option>Rejected</option></select></label></div>
    {error && <Notice tone="error">{error}</Notice>}{loading ? <LoadingState label="Collecting your applications…" /> : visible.length ? <div className="surface application-list">{visible.map((item) => <ApplicationRow key={item.id} application={item} />)}</div> : <EmptyState title={items.length ? 'No applications in this stage' : 'Your next application starts with a good fit'} body={items.length ? 'Try another filter to see your other opportunities.' : 'Explore published roles and apply when something feels right.'} action={<Link className="button button-secondary" to="/jobs"><BriefcaseBusiness size={15} />Browse open roles</Link>} />}
  </div>;
}
