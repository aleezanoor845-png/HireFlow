import { useEffect, useState } from 'react';
import { ArrowRight, ArrowUpRight, CalendarDays, Clock3, FileCheck2, Sparkles } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { CandidateCurrent, EmptyState, JobCard, LoadingState, Notice, PageHeading, formatDate } from '../components/Ui';
import { candidateApi } from '../services/api';
import type { CandidateInterview, DashboardData, Job } from '../types';
import type { CandidateOfferLetter } from '../services/api';
import { formatInterviewDateTime, formatInterviewCalendarDate, interviewDateKey, interviewDateParts } from '../../../utils/interview-time';

export function DashboardPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<DashboardData | null>(null); const [jobs, setJobs] = useState<Job[]>([]);
  const [offerNotice, setOfferNotice] = useState<CandidateOfferLetter | null>(null);
  const [error, setError] = useState(''); const [jobsError, setJobsError] = useState(''); const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    Promise.allSettled([candidateApi.dashboard(), candidateApi.jobs(new URLSearchParams({ limit: '3', page: '1', sort: 'newest' })), candidateApi.offers()])
      .then(([dashboardResult, jobsResult, offersResult]) => {
        if (!alive) return;
        if (dashboardResult.status === 'fulfilled') setData(dashboardResult.value);
        else setError(dashboardResult.reason instanceof Error ? dashboardResult.reason.message : 'Your dashboard could not be loaded.');
        if (jobsResult.status === 'fulfilled') setJobs(jobsResult.value.items);
        else setJobsError(jobsResult.reason instanceof Error ? jobsResult.reason.message : 'Recommended jobs could not be loaded.');
        if (offersResult.status === 'fulfilled') setOfferNotice(offersResult.value.find((offer) => !offer.candidateViewedAt) ?? null);
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);
  if (loading) return <LoadingState label="Gathering your latest updates…" />;
  if (error || !data) return <Notice tone="error">{error || 'Your dashboard could not be loaded.'}</Notice>;
  const current = data.currentApplication;
  async function acknowledgeOffer() {
    if (!offerNotice) return;
    try { await candidateApi.acknowledgeOffer(offerNotice.id); setOfferNotice(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Offer acknowledgment could not be saved.'); }
  }
  async function viewOffer() {
    if (!offerNotice) return;
    try { await candidateApi.acknowledgeOffer(offerNotice.id); setOfferNotice(null); navigate(`/offers?open=${encodeURIComponent(offerNotice.id)}`); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Offer acknowledgment could not be saved.'); }
  }
  return <div className="dashboard-page">
    <PageHeading eyebrow="Your candidate space" title={data.candidateName ? `Welcome back, ${data.candidateName}.` : 'Welcome to HireFlow.'} subtitle="A quick look at the opportunities and conversations moving forward." action={<Link className="button button-primary" to="/jobs">Explore jobs <ArrowRight size={16} /></Link>} />
    {data.developmentData && <Notice tone="info">Development sample data is active. Jobs, applications and interviews are temporary until the shared platform services are integrated.</Notice>}
    {offerNotice && <div className="offer-celebration-backdrop"><section className="offer-celebration surface" role="dialog" aria-modal="true" aria-labelledby="offer-celebration-title"><div className="offer-confetti" aria-hidden="true">{Array.from({ length: 14 }, (_, index) => <i key={index} />)}</div><span className="eyebrow">A NEW OPPORTUNITY</span><h2 id="offer-celebration-title">Congratulations, {offerNotice.candidateName}!</h2><p><strong>{offerNotice.companyName}</strong> has offered you the <strong>{offerNotice.jobTitle}</strong> role.</p><div className="offer-celebration-actions"><button className="button button-primary" onClick={() => void viewOffer()}>View offer letter <ArrowRight size={15} /></button><button className="button button-secondary" onClick={() => void acknowledgeOffer()}>Close</button></div></section></div>}
    {!data.interviewsAvailable && <Notice tone="info">Interview schedules are unavailable until interview database setup is complete. Your profile, jobs and applications are still available.</Notice>}
    <section className="dashboard-hero-grid">
      <article className="journey-panel surface">
        <div className="panel-heading"><div><span className="eyebrow">A CANDIDATE CURRENT</span><h2>{current ? current.jobTitle : 'Your journey starts here'}</h2><p>{current ? `${current.companyName} · Updated ${formatDate(current.history.at(-1)?.changedAt ?? current.submittedAt)}` : 'Explore roles that fit your skills and interests.'}</p></div>{current && <Link className="icon-link" to={`/applications/${current.id}`} aria-label="Open application details"><ArrowUpRight size={19} /></Link>}</div>
        <CandidateCurrent application={current} />
        {current && <div className="journey-foot"><span className="journey-indicator"><i />{current.status === 'Applied' ? 'Application submitted' : current.status === 'Interview Scheduled' ? 'Interview scheduled' : `Current stage · ${current.status}`}</span><Link to={`/applications/${current.id}`}>See all updates <ArrowRight size={14} /></Link></div>}
      </article>
      <article className="profile-progress-panel"><div className="progress-orbit" role="img" style={{ background: `conic-gradient(var(--sea-glass) 0 ${data.profileCompletion}%, #ffffff24 ${data.profileCompletion}% 100%)` }} aria-label={`${data.profileCompletion}% profile completion`}><span>{data.profileCompletion}<small>%</small></span></div><div className="progress-copy"><span className="eyebrow">PROFILE MOMENTUM</span><h2>{data.profileCompletion >= 80 ? 'Looking strong.' : 'A little more of you.'}</h2><p>A complete profile helps hiring teams understand what you bring.</p><Link className="button button-light" to="/profile">Continue profile <ArrowRight size={15} /></Link></div><img className="dashboard-orca" src="/assets/hireflow-orca.png" alt="HireFlow orca character" /><div className="profile-ripple ripple-one" /><div className="profile-ripple ripple-two" /></article>
    </section>
    <section className="stat-grid" aria-label="Application summary">
      <div className="stat-panel surface"><span className="stat-icon stat-icon-mist"><FileCheck2 size={18} /></span><span className="stat-label">Applications in progress</span><strong>{String(data.stats.inProgress).padStart(2, '0')}</strong><small>{data.stats.totalApplications} submitted overall</small><div className="stat-spark spark-teal"><i /><i /><i /><i /><i /><i /></div></div>
      <div className="stat-panel surface"><span className="stat-icon stat-icon-gold"><CalendarDays size={18} /></span><span className="stat-label">Interviews ahead</span><strong>{String(data.stats.interviews).padStart(2, '0')}</strong><small>{data.upcomingInterviews[0] ? `Next · ${formatInterviewDateTime(data.upcomingInterviews[0].startsAt)}` : 'No upcoming interviews yet'}</small><div className="stat-spark spark-gold"><i /><i /><i /><i /><i /><i /></div></div>
      <div className="stat-panel surface"><span className="stat-icon stat-icon-coral"><Sparkles size={18} /></span><span className="stat-label">Profile completeness</span><strong>{data.profileCompletion}<small className="percent">%</small></strong><small>{data.skillCount} skills listed</small><div className="stat-progress"><span style={{ width: `${data.profileCompletion}%` }} /></div></div>
    </section>
    <section className="dashboard-content-grid"><ApplicationActivity months={data.monthlyApplications} recentCount={data.recentActivity.length} /><UpcomingInterviews interviews={data.upcomingInterviews} /></section>
    <section className="recommended-section"><div className="section-heading"><div><span className="eyebrow">A FEW GOOD FITS</span><h2>Roles worth a closer look</h2><p>Open vacancies matched to the skills you’ve shared.</p></div><Link className="text-action" to="/jobs">Browse all roles <ArrowRight size={15} /></Link></div>{jobsError ? <Notice tone="info">Recommended jobs are unavailable: {jobsError}</Notice> : jobs.length ? <div className="job-card-grid">{jobs.slice(0, 3).map((job) => <JobCard key={job.id} job={job} onOpen={() => navigate(`/jobs/${job.id}`)} />)}</div> : <EmptyState title="New roles are on their way" body="Check back soon, or update your skills to help us find a better fit." action={<Link className="button button-secondary" to="/profile">Update your skills</Link>} />}</section>
  </div>;
}

function ApplicationActivity({ months, recentCount }: { months: DashboardData['monthlyApplications']; recentCount: number }) {
  const peak = Math.max(1, ...months.map((month) => month.count));
  const labels = [peak, Math.ceil(peak * .75), Math.ceil(peak * .5), Math.ceil(peak * .25), 0];
  return <article className="surface chart-panel"><div className="panel-heading"><div><span className="eyebrow">YOUR SEARCH RHYTHM</span><h2>Application activity</h2><p>Applications submitted over the past six months</p></div><span className="chart-period">6 months <span>⌄</span></span></div><div className="activity-chart" role="img" aria-label={`Applications submitted over six months: ${months.map(({ month, count }) => `${month}: ${count}`).join(', ')}`}><div className="chart-y-labels">{labels.map((label, index) => <span key={index}>{label}</span>)}</div><div className="chart-plot"><div className="chart-grid-lines"><i /><i /><i /><i /><i /></div><div className="chart-bars">{months.map(({ month, count }, index) => <div className="chart-bar-column" key={month}><div className={`chart-bar ${count > 0 && count === peak ? 'bar-active' : ''} ${index === 1 && count > 0 ? 'bar-warm' : ''}`} style={{ height: `${count ? count / peak * 100 : 0}%` }} title={`${count} application${count === 1 ? '' : 's'} in ${month}`} /><span>{month.toUpperCase()}</span></div>)}</div></div></div><div className="chart-footnote"><span><i className="legend-dot" />Applications</span><span>{recentCount} recent updates</span></div></article>;
}

function UpcomingInterviews({ interviews }: { interviews: CandidateInterview[] }) {
return <article className="surface upcoming-panel"><div className="panel-heading"><div><span className="eyebrow">MAKE ROOM FOR WHAT'S NEXT</span><h2>Upcoming interviews</h2></div><Link className="icon-link" to="/interviews" aria-label="Open interview calendar"><ArrowUpRight size={19} /></Link></div>{interviews.length ? <div className="upcoming-list">{interviews.slice(0, 3).map((interview) => { const dateKey = interviewDateKey(interview.startsAt); const day = interviewDateParts(interview.startsAt).day; return <div className="upcoming-interview" key={interview.id}><div className="interview-date"><span>{formatInterviewCalendarDate(dateKey, { month: 'short' })}</span><strong>{day}</strong></div><div className="interview-details"><strong>{interview.jobTitle}</strong><span>{interview.companyName}</span><small><Clock3 size={13} />{formatInterviewDateTime(interview.startsAt)} · {interview.interviewType}</small></div><span className="event-status">{interview.status}</span></div>; })}</div> : <EmptyState title="No interviews on the calendar" body="When a team schedules a conversation, you’ll see the details here." action={<Link className="text-action" to="/applications">Check your applications <ArrowRight size={14} /></Link>} />}<Link className="calendar-link" to="/interviews"><CalendarDays size={15} />Open interview calendar <ArrowRight size={14} /></Link></article>;
}
