import type { ReactNode } from 'react';
import { ArrowUpRight, Check, Clock3, FileText, MapPin, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CandidateApplication, Job } from '../types';

export function PageHeading({ eyebrow, title, subtitle, action }: { eyebrow?: string; title: string; subtitle?: string; action?: ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action && <div className="heading-action">{action}</div>}</div>;
}

export function Notice({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'success' | 'error' }) {
  return <div className={`notice notice-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</div>;
}

export function LoadingState({ label = 'Finding your place…' }: { label?: string }) {
  return <div className="loading-state" role="status"><span className="loading-wave"><i /><i /><i /></span><span>{label}</span></div>;
}

export function EmptyState({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return <div className="empty-state"><span className="empty-orbit"><Sparkles size={22} /></span><h3>{title}</h3><p>{body}</p>{action}</div>;
}

export function CandidateCurrent({ application, compact = false }: { application: CandidateApplication | null; compact?: boolean }) {
  const stages = ['Applied', 'Under Review', 'Shortlisted', 'Interview Scheduled', 'Decision'];
  const current = application?.status ?? '';
  let active = stages.findIndex((stage) => stage.toLowerCase() === current.toLowerCase());
  if (active < 0) {
    const status = current.toLowerCase();
    active = status.includes('review') ? 1 : status.includes('shortlist') ? 2 : status.includes('interview') ? 3 : ['hired', 'rejected', 'withdrawn'].includes(status) || status.includes('decision') || status.includes('offer') ? 4 : 0;
  }
  return <div className={`candidate-current ${compact ? 'current-compact' : ''}`} role="group" aria-label={`Application journey. Current stage: ${current || 'No active application'}`}>
    <div className="current-track">
      {stages.map((stage, index) => <div className={`current-step ${index < active ? 'is-complete' : ''} ${index === active ? 'is-current' : ''}`} key={stage}>
        <span className="current-node">{index < active ? <Check size={13} /> : index + 1}</span><span className="current-label">{stage}</span>
        {index < stages.length - 1 && <span className={`current-line ${index < active ? 'line-complete' : ''}`} aria-hidden="true" />}
      </div>)}
    </div>
    {application && !compact && <div className="current-caption"><span className="status-pulse" />{current} · {application.jobTitle} at {application.companyName}</div>}
  </div>;
}

export function StatusPill({ status }: { status: string }) {
  const tone = status.toLowerCase().includes('interview') || status.toLowerCase() === 'shortlisted' ? 'gold' : status.toLowerCase() === 'hired' ? 'green' : status.toLowerCase() === 'rejected' ? 'coral' : 'teal';
  return <span className={`status-pill status-${tone}`}><span />{status}</span>;
}

export function JobCard({ job, onOpen }: { job: Job; onOpen: () => void }) {
  return <article className="job-card">
    <div className="job-card-top"><span className="company-monogram">{job.companyName.slice(0, 1)}</span><span className="job-age"><Clock3 size={13} />{relativeDate(job.postedAt)}</span></div>
    <h3>{job.title}</h3><p className="company-name">{job.companyName}</p>
    <div className="job-meta"><span><MapPin size={14} />{job.location}</span><span>{job.workMode}</span><span>{job.employmentType}</span></div>
    <div className="skill-list">{job.requiredSkills.slice(0, 4).map((skill) => <span className="skill-chip" key={skill}>{skill}</span>)}</div>
    <button className="text-action" onClick={onOpen}>Explore role <ArrowUpRight size={15} /></button>
  </article>;
}

export function ApplicationRow({ application }: { application: CandidateApplication }) {
  return <Link className="application-row" to={`/applications/${application.id}`}>
    <span className="company-monogram">{application.companyName.slice(0, 1)}</span>
    <span className="application-row-copy"><strong>{application.jobTitle}</strong><small>{application.companyName} · Applied {formatDate(application.submittedAt)}</small></span>
    <StatusPill status={application.status} /><ArrowUpRight className="row-arrow" size={16} />
  </Link>;
}

export function CvFileBadge({ name }: { name: string }) {
  return <span className="cv-file-badge"><FileText size={16} /><span>{name}</span></span>;
}

export function formatDate(value: string) { return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(value)); }
export function relativeDate(value: string) {
  const days = Math.max(0, Math.floor((Date.now() - new Date(value).getTime()) / 86400000));
  return days === 0 ? 'Today' : days === 1 ? '1 day ago' : `${days} days ago`;
}
