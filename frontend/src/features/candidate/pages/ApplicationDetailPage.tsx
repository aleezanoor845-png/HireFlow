import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Building2, CalendarDays, CircleCheck, Clock3, FileText } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { CandidateCurrent, LoadingState, Notice, PageHeading, StatusPill, formatDate } from '../components/Ui';
import { candidateApi } from '../services/api';
import type { CandidateApplication } from '../types';

export function ApplicationDetailPage() {
  const { applicationId = '' } = useParams(); const [application, setApplication] = useState<CandidateApplication | null>(null); const [loading, setLoading] = useState(true); const [error, setError] = useState('');
  useEffect(() => { let alive = true; candidateApi.application(applicationId).then((value) => alive && setApplication(value)).catch((reason: Error) => alive && setError(reason.message)).finally(() => alive && setLoading(false)); return () => { alive = false; }; }, [applicationId]);
  if (loading) return <LoadingState label="Opening application journey…" />;
  if (!application) return <Notice tone="error">{error || 'This application could not be found.'}</Notice>;
  return <div className="application-detail-page"><Link className="back-link" to="/applications"><ArrowLeft size={15} />My applications</Link><PageHeading eyebrow="APPLICATION JOURNEY" title={application.jobTitle} subtitle={application.companyName} action={<StatusPill status={application.status} />} />
    <div className="application-detail-grid"><div className="application-detail-main"><section className="surface application-stage-card"><div className="panel-heading"><div><span className="eyebrow">CANDIDATE CURRENT</span><h2>Where things stand</h2><p>Follow the latest stage and any notes shared by the hiring team.</p></div><span className="stage-stamp"><CircleCheck size={16} />{application.status}</span></div><CandidateCurrent application={application} /></section>
        <section className="surface application-history"><div className="section-heading compact-heading"><div><span className="eyebrow">THE STORY SO FAR</span><h2>Application history</h2></div><span className="history-count">{application.history.length} updates</span></div><div className="history-timeline">{[...application.history].reverse().map((event, index) => <article className={`history-event ${index === 0 ? 'history-latest' : ''}`} key={event.id}><span className="history-node">{index === 0 ? <CircleCheck size={14} /> : <span />}</span><div className="history-event-body"><div className="history-event-top"><strong>{event.stage}</strong><time><Clock3 size={13} />{formatDate(event.changedAt)}</time></div>{event.note && <p>{event.note}</p>}</div></article>)}</div></section>
      </div><aside className="application-aside"><section className="surface application-facts"><span className="eyebrow">ROLE DETAILS</span><h2>At a glance</h2><div className="fact-row"><Building2 size={16} /><span><small>Company</small><strong>{application.companyName}</strong></span></div><div className="fact-row"><FileText size={16} /><span><small>Submitted</small><strong>{formatDate(application.submittedAt)}</strong></span></div><div className="fact-row"><CalendarDays size={16} /><span><small>Current stage</small><strong>{application.status}</strong></span></div><Link className="text-action" to="/jobs">Explore more roles <ArrowUpRight size={14} /></Link></section><div className="candidate-privacy-note"><span>✳</span><p>Your application details are private to you and the hiring team responsible for this role.</p></div></aside></div>
  </div>;
}
