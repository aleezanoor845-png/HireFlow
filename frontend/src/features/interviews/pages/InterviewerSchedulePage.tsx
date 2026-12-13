import { useEffect, useState } from 'react';
import { CalendarDays, Check, MapPin, Video } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { interviewerApi, type AssignedInterview } from '../services/api';
import { formatInterviewCalendarDate, formatInterviewDateTime, interviewDateKey } from '../../../utils/interview-time';

export function InterviewerSchedulePage() {
  const [searchParams] = useSearchParams();
  const view = searchParams.get('view') ?? 'overview';
  const [interviews, setInterviews] = useState<AssignedInterview[]>([]);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [ratings, setRatings] = useState<Record<string, Record<string, number>>>({});
  const [strengths, setStrengths] = useState<Record<string, string>>({});
  const [concerns, setConcerns] = useState<Record<string, string>>({});
  const [recommendations, setRecommendations] = useState<Record<string, 'STRONG_HIRE' | 'HIRE' | 'HOLD' | 'NO_HIRE'>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);

  function interviewHasStarted(value: string) { return new Date(value).getTime() <= Date.now(); }

  async function load() {
    try {
      setInterviews(await interviewerApi.assigned());
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your interviews could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, []);

  const visibleInterviews = interviews
    .filter((interview) => showCancelled || interview.status !== 'CANCELLED')
    .filter((interview) => view === 'scheduled' ? interview.status === 'SCHEDULED'
      : view === 'history' ? interview.status !== 'SCHEDULED'
        : view === 'evaluations' ? interview.status === 'COMPLETED'
          : interview.status === 'SCHEDULED' || interview.status === 'COMPLETED')
    .sort((first, second) => {
      const firstDate = new Date(first.startsAt).getTime();
      const secondDate = new Date(second.startsAt).getTime();
      const now = Date.now();
      const firstUpcoming = first.status === 'SCHEDULED' && firstDate >= now;
      const secondUpcoming = second.status === 'SCHEDULED' && secondDate >= now;
      if (firstUpcoming !== secondUpcoming) return firstUpcoming ? -1 : 1;
      if (firstUpcoming && secondUpcoming) return firstDate - secondDate;
      return secondDate - firstDate;
    }).slice(0, view === 'overview' ? 8 : undefined);

  const todayKey = interviewDateKey(new Date());
  const todayInterviews = interviews.filter((item) => interviewDateKey(item.startsAt) === todayKey && item.status === 'SCHEDULED').length;
  const upcomingCount = interviews.filter((item) => item.status === 'SCHEDULED' && new Date(item.startsAt).getTime() >= Date.now()).length;
  const evaluationsDue = interviews.filter((item) => item.status === 'COMPLETED' && item.attendanceOutcome === 'ATTENDED' && !item.evaluation).length;
  const completedCount = interviews.filter((item) => item.status === 'COMPLETED').length;

  async function submit(interview: AssignedInterview) {
    const note = (feedback[interview.id] ?? '').trim();
    if (!note) {
      setError('Add feedback before submitting your evaluation.');
      return;
    }
    setSavingId(interview.id);
    setError('');
    setNotice('');
    try {
      const criteria = interview.interviewKitSnapshot?.criteria ?? ['Communication', 'Role knowledge', 'Problem solving'].map((name) => ({ name, required: true }));
      const missingCriteria = criteria.filter((criterion) => criterion.required && ratings[interview.id]?.[criterion.name] === undefined);
      if (missingCriteria.length) { setError(`Rate each required criterion: ${missingCriteria.map((item) => item.name).join(', ')}.`); return; }
      const criterionRatings = criteria.filter(({ name }) => ratings[interview.id]?.[name] !== undefined).map(({ name }) => ({ criterion: name, rating: ratings[interview.id][name] }));
      await interviewerApi.submitEvaluation(interview.id, { overallScore: scores[interview.id] ?? 3, feedback: note, criterionRatings, strengths: strengths[interview.id] ?? '', concerns: concerns[interview.id] ?? '', recommendation: recommendations[interview.id] ?? 'HOLD' });
      setNotice('Your evaluation was submitted.');
      setFeedback((current) => ({ ...current, [interview.id]: '' }));
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Evaluation could not be submitted.');
    } finally {
      setSavingId('');
    }
  }

  async function record(interview: AssignedInterview, outcome: 'ATTENDED' | 'NO_SHOW') {
    setSavingId(interview.id); setError(''); setNotice('');
    try { await interviewerApi.recordAttendance(interview.id, outcome); setNotice(outcome === 'ATTENDED' ? 'Attendance recorded. You can now submit your evaluation.' : 'Candidate absence recorded for the recruiter.'); await load(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Attendance could not be recorded.'); }
    finally { setSavingId(''); }
  }

  return <div className="recruiter-page interviewer-page">
    <div className="recruiter-page-heading"><div><span className="eyebrow">YOUR ASSIGNED CONVERSATIONS</span><h1>{view === 'evaluations' ? 'Evaluations' : view === 'history' ? 'Interview history' : view === 'scheduled' ? 'My interviews' : 'Interviewer overview'}</h1><p>{view === 'evaluations' ? 'Complete evaluations for attended interviews and review the feedback you have submitted.' : view === 'history' ? 'Review completed, no-show and cancelled interviews assigned to you.' : view === 'scheduled' ? 'Review your upcoming conversations and record attendance after each scheduled start.' : 'Your assigned schedule, evaluations and recent interview activity.'}</p></div></div>
    {error && <div className="recruiter-error" role="alert">{error}</div>}
    {notice && <div className="interview-success" role="status"><Check size={16} />{notice}</div>}
    {!loading && view === 'overview' && <section className="interviewer-overview" aria-label="Interview overview"><article><span>Today · Asia/Karachi</span><strong>{todayInterviews}</strong></article><article><span>Upcoming interviews</span><strong>{upcomingCount}</strong></article><article><span>Evaluations awaiting completion</span><strong>{evaluationsDue}</strong></article><article><span>Completed interviews</span><strong>{completedCount}</strong></article></section>}
    {!loading && <div className="interviewer-history-controls">{(view === 'scheduled' || view === 'history') && <div className="interviewer-history-tabs"><a className={view === 'scheduled' ? 'active' : ''} href="/interviewer?view=scheduled">Scheduled</a><a className={view === 'history' ? 'active' : ''} href="/interviewer?view=history">History</a></div>}{(view === 'history' || view === 'overview') && interviews.some((interview) => interview.status === 'CANCELLED') && <label className="closed-role-toggle"><input type="checkbox" checked={showCancelled} onChange={(event) => setShowCancelled(event.target.checked)} />Show cancelled interviews</label>}</div>}
    {loading ? <div className="recruiter-empty surface">Loading your interview schedule…</div> : visibleInterviews.length ? <div className="interview-list">{visibleInterviews.map((interview) => {
      const completed = interview.status === 'COMPLETED';
      return <article className="surface interviewer-card" key={interview.id}>
        <div className="interview-card-date"><span>{formatInterviewCalendarDate(interviewDateKey(interview.startsAt), { month: 'short' })}</span><strong>{interviewDateKey(interview.startsAt).slice(-2)}</strong></div>
        <div className="interview-card-main"><span className={`job-status status-${interview.status.toLowerCase()}`}>{interview.status.replaceAll('_', ' ')}</span><h2>{interview.candidateName || 'Candidate'} · {interview.jobTitle}</h2><p>{interview.companyName} · {formatInterviewDateTime(interview.startsAt)} · {interview.durationMinutes} min</p><div className="interview-mode-line">{interview.interviewType === 'VIDEO' ? <Video size={14} /> : <MapPin size={14} />}{interview.interviewType}{interview.location ? ` · ${interview.location}` : ''}{interview.meetingUrl && <a href={interview.meetingUrl} target="_blank" rel="noreferrer">Open meeting link</a>}</div>{interview.interviewKitSnapshot && <details className="interview-context"><summary>{interview.interviewKitSnapshot.roundLabel} · {interview.interviewKitSnapshot.name} questions</summary>{interview.interviewKitSnapshot.questions.map((question, index) => <p key={index}><strong>{question.category || 'Question'}:</strong> {question.text}{question.guidance && <><br /><small>{question.guidance}</small></>}</p>)}</details>}<details className="interview-context"><summary>Candidate and interview details</summary><p><strong>Contact:</strong> {interview.candidateEmail || 'Not provided'}{interview.candidatePhone ? ` · ${interview.candidatePhone}` : ''}</p><p><strong>Profile:</strong> {interview.candidateTitle || 'No current title'}{interview.candidateLocation ? ` · ${interview.candidateLocation}` : ''}</p>{interview.candidateSummary && <p>{interview.candidateSummary}</p>}<p><strong>Candidate response:</strong> {interview.candidateAvailability.replaceAll('_', ' ').toLowerCase()}{interview.candidateResponseReason ? ` · ${interview.candidateResponseReason}` : ''}{interview.candidateResponseMessage ? ` · ${interview.candidateResponseMessage}` : ''}</p>{interview.cancellationReason && <p><strong>Cancellation reason:</strong> {interview.cancellationReason}</p>}</details><p><strong>Attendance:</strong> {interview.status === 'COMPLETED' && interview.attendanceOutcome === 'PENDING' ? 'Not separately recorded (completed before attendance tracking)' : interview.attendanceOutcome.replaceAll('_', ' ').toLowerCase()}</p>{interview.evaluation && <div className="interview-review-note"><strong>Your evaluation · {interview.evaluation.overallScore}/5</strong><p>{interview.evaluation.feedback}</p></div>}</div>
        {interview.status === 'SCHEDULED' && interview.attendanceOutcome === 'PENDING' && interviewHasStarted(interview.startsAt) && <div className="interview-card-actions"><button type="button" className="button button-primary" disabled={savingId === interview.id} onClick={() => void record(interview, 'ATTENDED')}>{savingId === interview.id ? 'Saving…' : 'Candidate attended'}</button><button type="button" className="button button-secondary" disabled={savingId === interview.id} onClick={() => void record(interview, 'NO_SHOW')}>Candidate absent</button></div>}
        {completed && interview.attendanceOutcome === 'ATTENDED' && !interview.evaluation && <form className="interviewer-evaluation-form" onSubmit={(event) => { event.preventDefault(); void submit(interview); }}><h3>Interview scorecard</h3>{(interview.interviewKitSnapshot?.criteria ?? ['Communication', 'Role knowledge', 'Problem solving'].map((name) => ({ name, required: true }))).map((criterion) => <label key={criterion.name}>{criterion.name}{criterion.required && ' · required'}<select required={criterion.required} value={ratings[interview.id]?.[criterion.name] ?? ''} onChange={(event) => setRatings((current) => ({ ...current, [interview.id]: { ...current[interview.id], [criterion.name]: Number(event.target.value) } }))}><option value="">Choose a rating</option><option value={1}>1 · Needs improvement</option><option value={2}>2 · Developing</option><option value={3}>3 · Meets expectations</option><option value={4}>4 · Strong</option><option value={5}>5 · Excellent</option></select></label>)}<label>Overall rating<select value={scores[interview.id] ?? 3} onChange={(event) => setScores((current) => ({ ...current, [interview.id]: Number(event.target.value) }))}><option value={1}>1 · Needs improvement</option><option value={2}>2 · Developing</option><option value={3}>3 · Meets expectations</option><option value={4}>4 · Strong</option><option value={5}>5 · Excellent</option></select></label><label>Strengths<textarea maxLength={2000} value={strengths[interview.id] ?? ''} onChange={(event) => setStrengths((current) => ({ ...current, [interview.id]: event.target.value }))} /></label><label>Areas of concern<textarea maxLength={2000} value={concerns[interview.id] ?? ''} onChange={(event) => setConcerns((current) => ({ ...current, [interview.id]: event.target.value }))} /></label><label>Recommendation<select value={recommendations[interview.id] ?? 'HOLD'} onChange={(event) => setRecommendations((current) => ({ ...current, [interview.id]: event.target.value as typeof current[string] }))}><option value="STRONG_HIRE">Strong Hire</option><option value="HIRE">Hire</option><option value="HOLD">Hold</option><option value="NO_HIRE">No Hire</option></select></label><label>Overall feedback<textarea required minLength={1} maxLength={5000} value={feedback[interview.id] ?? ''} onChange={(event) => setFeedback((current) => ({ ...current, [interview.id]: event.target.value }))} placeholder="Share evidence-based observations…" /></label><button className="button button-primary" disabled={savingId === interview.id}>{savingId === interview.id ? 'Submitting…' : 'Submit evaluation'} <Check size={15} /></button></form>}
        {completed && interview.attendanceOutcome === 'PENDING' && <p className="recruiter-muted">This interview was completed before attendance tracking. Historical attendance is not reconstructed, so an evaluation cannot be submitted here.</p>}
      </article>;
    })}</div> : <div className="recruiter-empty surface"><CalendarDays size={23} /><h2>{interviews.length ? 'No current interviews' : 'No interviews assigned yet'}</h2><p>{interviews.length ? 'Cancelled interviews are hidden. Turn on “Show cancelled interviews” to review them.' : 'When a recruiter assigns you to an interview, its details will appear here.'}</p></div>}
  </div>;
}
