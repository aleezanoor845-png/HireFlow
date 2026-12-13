import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Download, UserRound, X } from 'lucide-react';
import { Link, useSearchParams, useParams } from 'react-router-dom';
import { recruiterApi, type Application, type CompanyInterview, type CvSkillAnalysis, type Job, type RecruiterOffer } from '../services/api';
import { formatInterviewDateTime, interviewDateKey } from '../../../utils/interview-time';
import { isApiRequestAborted } from '../../../services/http';
import { cvActionLabel, finishCvAction, tryBeginCvAction, type CvAction } from './cv-action-state';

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
  const [offers, setOffers] = useState<RecruiterOffer[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [offerEditingId, setOfferEditingId] = useState('');
  const [offerDraft, setOfferDraft] = useState({ compensationDetails: '', employmentType: '', proposedStartDate: '', expiresAt: '', additionalDetails: '' });
  const [cvActionById, setCvActionById] = useState<Record<string, CvAction>>({});
  const [cvError, setCvError] = useState<Record<string, string>>({});
  const [cvAnalysis, setCvAnalysis] = useState<Record<string, CvSkillAnalysis>>({});
  const [cvPreview, setCvPreview] = useState<{ application: Application; blob: Blob; url: string; downloadName: string } | null>(null);
  const cvActionsInFlight = useRef(new Set<string>());
  const pageController = useRef<AbortController | null>(null);
  const selectedJobId = searchParams.get('jobId') ?? '';
  const requestedApplicationId = searchParams.get('applicationId') ?? '';

  useEffect(() => {
    if (!cvPreview) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeCvPreview();
      if (event.key === 'Tab') {
        const nodes = Array.from(document.querySelectorAll<HTMLElement>('.cv-preview-dialog a[href], .cv-preview-dialog button:not(:disabled)'));
        if (!nodes.length) return;
        const first = nodes[0]; const last = nodes[nodes.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }
    };
    document.addEventListener('keydown', closeOnEscape);
    document.body.style.overflow = 'hidden';
    document.querySelector<HTMLElement>('.cv-preview-close')?.focus();
    return () => {
      document.removeEventListener('keydown', closeOnEscape);
      document.body.style.overflow = '';
      URL.revokeObjectURL(cvPreview.url);
      previousFocus?.focus();
    };
  }, [cvPreview]);

  function closeCvPreview() {
    setCvPreview((current) => { if (current) URL.revokeObjectURL(current.url); return null; });
  }

  async function load(signal?: AbortSignal) {
    setLoading(true);
    try {
      const [jobRows, applicationRows, interviewRows, offerRows] = await Promise.all([
        recruiterApi.jobs(companyId, signal),
        recruiterApi.applications(companyId, selectedJobId || undefined, signal),
        recruiterApi.interviews(companyId, signal),
        recruiterApi.offers(companyId),
      ]);
      setJobs(jobRows);
      setApplications(applicationRows);
      setInterviews(interviewRows);
      setOffers(offerRows);
      setError('');
    } catch (cause) {
      if (!isApiRequestAborted(cause)) setError(cause instanceof Error ? cause.message : 'Applications could not be loaded.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    pageController.current = controller;
    void load(controller.signal);
    return () => {
      controller.abort();
      if (pageController.current === controller) pageController.current = null;
    };
  }, [companyId, selectedJobId]);

  useEffect(() => {
    if (!requestedApplicationId || !applications.some((item) => item.id === requestedApplicationId)) return;
    window.setTimeout(() => document.getElementById(`application-${requestedApplicationId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  }, [applications, requestedApplicationId]);

  async function updateStage(application: Application, status: string, offer?: typeof offerDraft) {
    setSavingId(application.id);
    setError('');
    try { await recruiterApi.updateStage(companyId, application.id, status, undefined, offer); setOfferEditingId(''); await load(pageController.current?.signal); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Application stage could not be updated.'); }
    finally { setSavingId(''); }
  }

  async function withdrawOffer(offerId: string) {
    setError(''); setSavingId(offerId);
    try { await recruiterApi.withdrawOffer(companyId, offerId); setOffers((current) => current.map((offer) => offer.id === offerId ? { ...offer, status: 'WITHDRAWN' } : offer)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Offer could not be withdrawn.'); }
    finally { setSavingId(''); }
  }

  async function analyzeCv(application: Application) {
    if (!tryBeginCvAction(cvActionsInFlight.current, application.id)) return;
    setCvActionById((current) => ({ ...current, [application.id]: 'analyze' }));
    setCvError((current) => ({ ...current, [application.id]: '' }));
    try {
      const result = await recruiterApi.analyzeApplicantCv(companyId, application.id, pageController.current?.signal);
      setCvAnalysis((current) => ({ ...current, [application.id]: result }));
    } catch (cause) {
      if (!isApiRequestAborted(cause)) setCvError((current) => ({ ...current, [application.id]: cause instanceof Error ? cause.message : 'CV skills could not be analyzed.' }));
    } finally {
      finishCvAction(cvActionsInFlight.current, application.id);
      setCvActionById((current) => { const next = { ...current }; delete next[application.id]; return next; });
    }
  }

  async function openCv(application: Application) {
    if (!tryBeginCvAction(cvActionsInFlight.current, application.id)) return;
    setCvActionById((current) => ({ ...current, [application.id]: 'open' }));
    setCvError((current) => ({ ...current, [application.id]: '' }));
    try {
      const blob = await recruiterApi.applicantCv(companyId, application.id, pageController.current?.signal);
      const url = URL.createObjectURL(blob);
      const extension = blob.type.toLowerCase().includes('pdf') ? '.pdf' : blob.type.toLowerCase().includes('wordprocessingml') ? '.docx' : blob.type.toLowerCase().includes('msword') ? '.doc' : '';
      setCvPreview({ application, blob, url, downloadName: `candidate-${application.id}-cv${extension}` });
    } catch (cause) {
      if (!isApiRequestAborted(cause)) setCvError((current) => ({ ...current, [application.id]: cause instanceof Error ? cause.message : 'CV could not be opened.' }));
    } finally {
      finishCvAction(cvActionsInFlight.current, application.id);
      setCvActionById((current) => { const next = { ...current }; delete next[application.id]; return next; });
    }
  }

    return <div className="recruiter-page">
    <Link className="recruiter-back-link" to={`/recruiter/companies/${companyId}`}><ArrowLeft size={15} /> Company workspace</Link>
    <div className="recruiter-page-heading"><div><span className="eyebrow">CANDIDATE JOURNEYS</span><h1>Applicant review</h1><p>Review applications and record each stage change.</p></div><label className="application-job-filter">Filter by role<select value={selectedJobId} onChange={(event) => setSearchParams(event.target.value ? { jobId: event.target.value } : {})}><option value="">All roles</option>{jobs.map((job) => <option key={job.id} value={job.id}>{job.title}</option>)}</select></label></div>
    {error && <div className="recruiter-error" role="alert">{error} <button className="button button-secondary" type="button" onClick={() => void load(pageController.current?.signal)}>Retry</button></div>}
    {interviews.some((interview) => interview.evaluations.length > 0) && <section className="candidate-evaluation-list"><div className="recruiter-section-heading"><div><span className="eyebrow">INTERVIEW FEEDBACK</span><h2>Submitted evaluations</h2></div></div>{interviews.flatMap((interview) => interview.evaluations.map((evaluation) => <details className="candidate-evaluation-details" key={evaluation.id}><summary>{interview.candidateName || 'Candidate'} · {interview.jobTitle} · {evaluation.overallScore}/5</summary><p><strong>{evaluation.interviewerName || 'Interviewer'}</strong> · Interview on {formatInterviewDateTime(interview.startsAt)} · Submitted {formatInterviewDateTime(evaluation.submittedAt)}</p><p><strong>Recommendation:</strong> {(evaluation.recommendation || 'HOLD').replaceAll('_', ' ')}</p>{evaluation.criterionRatings?.map((rating) => <p key={rating.criterion}><strong>{rating.criterion}:</strong> {rating.rating}/5{rating.feedback ? ` · ${rating.feedback}` : ''}</p>)}{evaluation.strengths && <p><strong>Strengths:</strong> {evaluation.strengths}</p>}{evaluation.concerns && <p><strong>Areas of concern:</strong> {evaluation.concerns}</p>}<p>{evaluation.feedback}</p></details>))}</section>}
    {offers.length > 0 && <section className="recruiter-offer-list surface"><div className="recruiter-section-heading"><div><span className="eyebrow">OFFER TRACKING</span><h2>Candidate offers</h2></div></div>{offers.map((offer) => <article key={offer.id}><div><strong>{offer.candidateName} · {offer.jobTitle}</strong><p>Status: <span className={`job-status status-${offer.status.toLowerCase()}`}>{offer.status}</span>{offer.compensationDetails && ` · ${offer.compensationDetails}`}{offer.expiresAt && ` · Respond by ${offer.expiresAt}`}</p><details><summary>Offer history</summary>{offer.history.map((event, index) => <p key={`${event.createdAt}-${index}`}>{event.previousStatus ? `${event.previousStatus} → ` : ''}{event.status} · {event.changedBy} · {new Date(event.createdAt).toLocaleString(undefined, { timeZone: 'Asia/Karachi' })}{event.note && ` · ${event.note}`}</p>)}</details></div>{offer.status === 'PENDING' && <button type="button" className="button button-secondary" disabled={savingId === offer.id} onClick={() => void withdrawOffer(offer.id)}>{savingId === offer.id ? 'Withdrawing…' : 'Withdraw offer'}</button>}</article>)}</section>}
    {loading && applications.length === 0 ? <div className="recruiter-empty surface"><h3>Loading applicants…</h3><p>Applications are being retrieved for this workspace.</p></div> : applications.length > 0 ? <div className="recruiter-applications">{applications.map((application) => { const analysis = cvAnalysis[application.id]; const activeAction = cvActionById[application.id]; return <article className="recruiter-application surface" key={application.id}><div className="candidate-review-mark"><UserRound size={19} /></div><div className="candidate-review-copy"><span className="eyebrow">{application.jobTitle}</span><h2>{application.candidateName || 'Candidate'}</h2><p>{application.candidateTitle || 'Professional profile'}{application.candidateLocation ? ` · ${application.candidateLocation}` : ''}</p>{application.candidateSummary && <p className="candidate-review-summary">{application.candidateSummary}</p>}<small>Applied {new Date(application.submittedAt).toLocaleDateString()}</small><div className="candidate-history">{application.history.map((item) => <span key={item.id}>{item.newStatus.replaceAll('_', ' ')} · {new Date(item.createdAt).toLocaleDateString()}</span>)}</div>{analysis?.match && <section className="candidate-skill-match" aria-label="CV-based weighted skill match"><div className="candidate-skill-match-heading"><strong>CV-based weighted match</strong><span>{analysis.match.score}%</span></div><p>Based on explicit CV evidence and job requirements. Profile-selected and inferred skills are excluded.</p><div><strong>Matched requirements</strong><span>{analysis.matchingSkills.map((skill) => skill.name).join(', ') || 'None'}</span></div><div><strong>Missing or unverified</strong><span>{analysis.missingRequirements.join(', ') || 'None'}</span></div></section>}{!analysis && <p className="candidate-skill-match-unavailable">Run Analyze CV to see a weighted match from the CV. Profile skills do not count as CV evidence.</p>}<section className="candidate-cv-review"><strong>Candidate CV</strong><div><button className="button button-secondary" type="button" disabled={Boolean(activeAction)} onClick={() => void openCv(application)}>{activeAction === 'open' ? 'Loading CV…' : 'Open CV'}</button><button className="button button-secondary" type="button" disabled={Boolean(activeAction)} onClick={() => void analyzeCv(application)}>{cvActionLabel('analyze', activeAction, Boolean(analysis))}</button></div>{cvError[application.id] && <p className="recruiter-error" role="alert">{cvError[application.id]}</p>}{analysis && <div className="candidate-cv-analysis"><small>{analysis.originalName} · {analysis.extractionMethod}</small><p><strong>Confirmed profile skills (not used for matching):</strong> {analysis.confirmedSkills.join(', ') || 'None'}</p><div className="cv-skill-evidence"><strong>CV skills and verified evidence</strong>{analysis.skillsFound.length ? analysis.skillsFound.map((skill) => <p key={`${skill.canonicalName}-${skill.classification}`}><b>{skill.canonicalName}</b> · {skill.classification.toLowerCase()} · {Math.round(skill.confidence * 100)}% confidence<small>{skill.evidence}</small></p>) : <p>No evidence-supported skills were identified.</p>}</div><p><strong>Relevant experience:</strong> {analysis.experienceSummary || 'No experience summary returned.'}{analysis.experienceSummaryEvidence && <small>Evidence: “{analysis.experienceSummaryEvidence}”</small>}</p>{analysis.responsibilities.length > 0 && <p><strong>Responsibilities:</strong> {analysis.responsibilities.map((item) => item.text + ' — evidence: “' + item.evidence + '”').join(' · ')}</p>}{!analysis.match && <p className="candidate-skill-match-unavailable">This job has no required skills, so no match score is calculated.</p>}<div className="cv-skill-evidence"><strong>Additional CV skills</strong>{analysis.additionalSkills.length ? analysis.additionalSkills.map((skill) => <p key={`${skill.name}-${skill.classification}`}>{skill.name} · {skill.classification.toLowerCase()}<small>{skill.evidence}</small></p>) : <p>No additional skills identified.</p>}</div></div>}</section></div><div className="candidate-review-actions"><span className={`job-status status-${application.status.toLowerCase()}`}>{application.status.replaceAll('_', ' ')}</span><label>Move to<select disabled={savingId === application.id || ['HIRED', 'REJECTED', 'WITHDRAWN'].includes(application.status)} value="" onChange={(event) => { if (event.target.value === 'OFFERED') { setOfferEditingId(application.id); setOfferDraft({ compensationDetails: '', employmentType: '', proposedStartDate: '', expiresAt: '', additionalDetails: '' }); } else if (event.target.value) void updateStage(application, event.target.value); }}><option value="">Choose stage</option>{(stagesByCurrentStatus[application.status] ?? []).map((stage) => <option key={stage} value={stage}>{stage.replaceAll('_', ' ')}</option>)}</select></label>{offerEditingId === application.id && <form className="offer-issue-form" onSubmit={(event) => { event.preventDefault(); void updateStage(application, 'OFFERED', offerDraft); }}><strong>Offer details</strong><small>Enter confirmed terms only. Leave unknown terms blank.</small><label>Compensation<input value={offerDraft.compensationDetails} maxLength={500} onChange={(event) => setOfferDraft({ ...offerDraft, compensationDetails: event.target.value })} /></label><label>Employment type<input value={offerDraft.employmentType} maxLength={40} onChange={(event) => setOfferDraft({ ...offerDraft, employmentType: event.target.value })} /></label><label>Proposed start date<input type="date" value={offerDraft.proposedStartDate} onChange={(event) => setOfferDraft({ ...offerDraft, proposedStartDate: event.target.value })} /></label><label>Respond by<input type="date" min={interviewDateKey(new Date())} value={offerDraft.expiresAt} onChange={(event) => setOfferDraft({ ...offerDraft, expiresAt: event.target.value })} /></label><label>Additional details<textarea maxLength={4000} value={offerDraft.additionalDetails} onChange={(event) => setOfferDraft({ ...offerDraft, additionalDetails: event.target.value })} /></label><button className="button button-primary" disabled={savingId === application.id}>{savingId === application.id ? 'Issuing…' : 'Issue offer'}</button><button className="button button-secondary" type="button" onClick={() => setOfferEditingId('')}>Cancel</button></form>}{savingId === application.id && <small>Saving stage…</small>}{['SHORTLISTED', 'INTERVIEW_SCHEDULED'].includes(application.status) && <Link className="button button-secondary application-schedule-link" to={`/recruiter/companies/${companyId}/interviews?applicationId=${encodeURIComponent(application.id)}`}>Schedule interview</Link>}<span className="stage-note"><Check size={13} /> Changes are recorded in the application history.</span></div></article>; })}</div> : !loading && !error ? <div className="recruiter-empty surface"><UserRound size={22} /><h3>No applications to review</h3><p>Applications will appear here when candidates apply to your published roles.</p></div> : null}
    {cvPreview && <div className="cv-preview-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeCvPreview(); }}><section className="cv-preview-dialog" role="dialog" aria-modal="true" aria-label={`${cvPreview.application.candidateName || 'Candidate'} CV`}><header><div><strong>{cvPreview.application.candidateName || 'Candidate'} · CV</strong><p>{cvPreview.application.jobTitle}</p></div><div><a className="button button-secondary" href={cvPreview.url} download={cvPreview.downloadName}><Download size={15} /> Download</a><button className="button button-secondary cv-preview-close" type="button" onClick={closeCvPreview} aria-label="Close CV preview"><X size={17} /> Close</button></div></header>{cvPreview.blob.type.toLowerCase().includes('pdf') ? <iframe title="Candidate CV preview" src={cvPreview.url} /> : <div className="cv-preview-fallback"><h2>Preview is not available for this document type.</h2><p>Download the file to review it in a compatible application.</p><a className="button button-primary" href={cvPreview.url} download={cvPreview.downloadName}><Download size={15} /> Download document</a></div>}</section></div>}
  </div>;
}
