import { useEffect, useState } from 'react';
import { ArrowLeft, Check, UserRound } from 'lucide-react';
import { Link, useSearchParams, useParams } from 'react-router-dom';
import { recruiterApi, type Application, type CompanyInterview, type Job } from '../services/api';

const stagesByCurrentStatus: Record<string, string[]> = {
  APPLIED: ['UNDER_REVIEW', 'SHORTLISTED', 'REJECTED'],
  UNDER_REVIEW: ['SHORTLISTED', 'OFFERED', 'REJECTED'],
  SHORTLISTED: ['OFFERED', 'REJECTED'],
  INTERVIEW_SCHEDULED: ['OFFERED', 'REJECTED'],
  OFFERED: ['HIRED', 'REJECTED'],
};

export function CompanyApplicationsPage() {
  const { companyId = '' } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const [applications, setApplications] = useState<Application[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [interviews, setInterviews] = useState<CompanyInterview[]>([]);
  const [error, setError] = useState('');
  const [savingId, setSavingId] = useState('');
  const selectedJobId = searchParams.get('jobId') ?? '';

  async function load() {
    try {
      const [jobRows, applicationRows, interviewRows] = await Promise.all([recruiterApi.jobs(companyId), recruiterApi.applications(companyId, selectedJobId || undefined), recruiterApi.interviews(companyId)]);
      setJobs(jobRows);
      setApplications(applicationRows);
      setInterviews(interviewRows);
      setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Applications could not be loaded.'); }
  }

  useEffect(() => { void load(); }, [companyId, selectedJobId]);

  async function updateStage(application: Application, status: string) {
    setSavingId(application.id);
    setError('');
    try { await recruiterApi.updateStage(companyId, application.id, status); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Application stage could not be updated.'); }
    finally { setSavingId(''); }
  }

  return <div className="recruiter-page">
    <Link className="recruiter-back-link" to={`/recruiter/companies/${companyId}`}><ArrowLeft size={15} /> Company workspace</Link>
    <div className="recruiter-page-heading"><div><span className="eyebrow">CANDIDATE JOURNEYS</span><h1>Applicant review</h1><p>Review applications and record each stage change.</p></div><label className="application-job-filter">Filter by role<select value={selectedJobId} onChange={(event) => setSearchParams(event.target.value ? { jobId: event.target.value } : {})}><option value="">All roles</option>{jobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}</select></label></div>
    {error && <div className="recruiter-error" role="alert">{error}</div>}
    {interviews.some((interview) => interview.evaluations.length > 0) && <section className="candidate-evaluation-list"><div className="recruiter-section-heading"><div><span className="eyebrow">INTERVIEW FEEDBACK</span><h2>Submitted evaluations</h2></div></div>{interviews.flatMap((interview) => interview.evaluations.map((evaluation) => <details className="candidate-evaluation-details" key={evaluation.id}><summary>{interview.candidateName || 'Candidate'} · {interview.jobTitle} · {evaluation.overallScore}/5</summary><p><strong>{evaluation.interviewerName || 'Interviewer'}</strong> · Interview on {new Date(interview.startsAt).toLocaleDateString()} · Submitted {new Date(evaluation.submittedAt).toLocaleString()}</p><p>{evaluation.feedback}</p></details>))}</section>}
    {applications.length ? <div className="recruiter-applications">{applications.map((application) => <article className="recruiter-application surface" key={application.id}><div className="candidate-review-mark"><UserRound size={19} /></div><div className="candidate-review-copy"><span className="eyebrow">{application.jobTitle}</span><h2>{application.candidateName || 'Candidate'}</h2><p>{application.candidateTitle || 'Professional profile'}{application.candidateLocation ? ` · ${application.candidateLocation}` : ''}</p>{application.candidateSummary && <p className="candidate-review-summary">{application.candidateSummary}</p>}<small>Applied {new Date(application.submittedAt).toLocaleDateString()}</small><div className="candidate-history">{application.history.map((item) => <span key={item.id}>{item.newStatus.replaceAll('_', ' ')} · {new Date(item.createdAt).toLocaleDateString()}</span>)}</div>{application.skillMatch ? <section className="candidate-skill-match" aria-label="Explainable skill similarity"><div className="candidate-skill-match-heading"><strong>Skill match</strong><span>{application.skillMatch.score}%</span></div><p>Based on the candidate's skills and the requirements for this role.</p><div><strong>Matched</strong><span>{application.skillMatch.matchedSkills.length ? application.skillMatch.matchedSkills.join(', ') : 'No shared skills yet'}</span></div><div><strong>Missing</strong><span>{application.skillMatch.missingSkills.length ? application.skillMatch.missingSkills.join(', ') : 'None'}</span></div></section> : <p className="candidate-skill-match-unavailable">A skill score is unavailable because this job has no required skills.</p>}</div><div className="candidate-review-actions"><span className={`job-status status-${application.status.toLowerCase()}`}>{application.status.replaceAll('_', ' ')}</span><label>Move to<select disabled={savingId === application.id || ['HIRED', 'REJECTED', 'WITHDRAWN'].includes(application.status)} value="" onChange={(event) => { if (event.target.value) void updateStage(application, event.target.value); }}><option value="">Choose stage</option>{(stagesByCurrentStatus[application.status] ?? []).map((stage) => <option key={stage} value={stage}>{stage.replaceAll('_', ' ')}</option>)}</select></label>{savingId === application.id && <small>Saving stage…</small>}{['SHORTLISTED', 'INTERVIEW_SCHEDULED'].includes(application.status) && <Link className="button button-secondary application-schedule-link" to={`/recruiter/companies/${companyId}/interviews?applicationId=${encodeURIComponent(application.id)}`}>Schedule interview</Link>}<span className="stage-note"><Check size={13} /> Changes are recorded in the application history.</span></div></article>)}</div> : <div className="recruiter-empty surface"><UserRound size={22} /><h3>No applications to review</h3><p>Applications will appear here when candidates apply to your published roles.</p></div>}
  </div>;
}
