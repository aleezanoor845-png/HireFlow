import { useEffect, useState } from 'react';
import { CalendarDays, Check, MapPin, Video } from 'lucide-react';
import { interviewerApi, type AssignedInterview } from '../services/api';

export function InterviewerSchedulePage() {
  const [interviews, setInterviews] = useState<AssignedInterview[]>([]);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCancelled, setShowCancelled] = useState(false);

  function isScheduledToday(value: string) {
    const key = (date: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(date);
    return key(new Date(value)) === key(new Date());
  }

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
    .sort((first, second) => {
      const firstDate = new Date(first.startsAt).getTime();
      const secondDate = new Date(second.startsAt).getTime();
      const now = Date.now();
      const firstUpcoming = first.status === 'SCHEDULED' && firstDate >= now;
      const secondUpcoming = second.status === 'SCHEDULED' && secondDate >= now;
      if (firstUpcoming !== secondUpcoming) return firstUpcoming ? -1 : 1;
      if (firstUpcoming && secondUpcoming) return firstDate - secondDate;
      return secondDate - firstDate;
    });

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
      await interviewerApi.submitEvaluation(interview.id, scores[interview.id] ?? 3, note);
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
    <div className="recruiter-page-heading"><div><span className="eyebrow">YOUR ASSIGNED CONVERSATIONS</span><h1>My interviews</h1><p>Review the details for your assigned conversations and record an evaluation after each one is complete.</p></div></div>
    {error && <div className="recruiter-error" role="alert">{error}</div>}
    {notice && <div className="interview-success" role="status"><Check size={16} />{notice}</div>}
    {!loading && interviews.some((interview) => interview.status === 'CANCELLED') && <label className="closed-role-toggle"><input type="checkbox" checked={showCancelled} onChange={(event) => setShowCancelled(event.target.checked)} />Show cancelled interviews</label>}
    {loading ? <div className="recruiter-empty surface">Loading your interview schedule…</div> : visibleInterviews.length ? <div className="interview-list">{visibleInterviews.map((interview) => {
      const completed = interview.status === 'COMPLETED';
      return <article className="surface interviewer-card" key={interview.id}>
        <div className="interview-card-date"><span>{new Intl.DateTimeFormat(undefined, { month: 'short' }).format(new Date(interview.startsAt))}</span><strong>{new Date(interview.startsAt).getDate()}</strong></div>
        <div className="interview-card-main"><span className={`job-status status-${interview.status.toLowerCase()}`}>{interview.status.replaceAll('_', ' ')}</span><h2>{interview.candidateName || 'Candidate'} · {interview.jobTitle}</h2><p>{interview.companyName} · {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(interview.startsAt))} · {interview.durationMinutes} min</p><div className="interview-mode-line">{interview.interviewType === 'VIDEO' ? <Video size={14} /> : <MapPin size={14} />}{interview.interviewType}{interview.location ? ` · ${interview.location}` : ''}{interview.meetingUrl && <a href={interview.meetingUrl} target="_blank" rel="noreferrer">Open meeting link</a>}</div><details className="interview-context"><summary>Candidate and interview details</summary><p><strong>Contact:</strong> {interview.candidateEmail || 'Not provided'}{interview.candidatePhone ? ` · ${interview.candidatePhone}` : ''}</p><p><strong>Profile:</strong> {interview.candidateTitle || 'No current title'}{interview.candidateLocation ? ` · ${interview.candidateLocation}` : ''}</p>{interview.candidateSummary && <p>{interview.candidateSummary}</p>}<p><strong>Candidate response:</strong> {interview.candidateAvailability.replaceAll('_', ' ').toLowerCase()}{interview.candidateResponseReason ? ` · ${interview.candidateResponseReason}` : ''}{interview.candidateResponseMessage ? ` · ${interview.candidateResponseMessage}` : ''}</p>{interview.cancellationReason && <p><strong>Cancellation reason:</strong> {interview.cancellationReason}</p>}</details><p><strong>Attendance:</strong> {interview.status === 'COMPLETED' && interview.attendanceOutcome === 'PENDING' ? 'Not separately recorded (completed before attendance tracking)' : interview.attendanceOutcome.replaceAll('_', ' ').toLowerCase()}</p>{interview.evaluation && <div className="interview-review-note"><strong>Your evaluation · {interview.evaluation.overallScore}/5</strong><p>{interview.evaluation.feedback}</p></div>}</div>
        {interview.status === 'SCHEDULED' && interview.attendanceOutcome === 'PENDING' && isScheduledToday(interview.startsAt) && <div className="interview-card-actions"><button type="button" className="button button-primary" disabled={savingId === interview.id} onClick={() => void record(interview, 'ATTENDED')}>{savingId === interview.id ? 'Saving…' : 'Candidate attended'}</button><button type="button" className="button button-secondary" disabled={savingId === interview.id} onClick={() => void record(interview, 'NO_SHOW')}>Candidate absent</button></div>}
        {completed && !interview.evaluation && <form className="interviewer-evaluation-form" onSubmit={(event) => { event.preventDefault(); void submit(interview); }}><label>Overall rating<select value={scores[interview.id] ?? 3} onChange={(event) => setScores((current) => ({ ...current, [interview.id]: Number(event.target.value) }))}><option value={1}>1 · Needs improvement</option><option value={2}>2 · Developing</option><option value={3}>3 · Meets expectations</option><option value={4}>4 · Strong</option><option value={5}>5 · Excellent</option></select></label><label>Evaluation feedback<textarea required minLength={1} maxLength={5000} value={feedback[interview.id] ?? ''} onChange={(event) => setFeedback((current) => ({ ...current, [interview.id]: event.target.value }))} placeholder="Share evidence-based observations…" /></label><button className="button button-primary" disabled={savingId === interview.id}>{savingId === interview.id ? 'Submitting…' : 'Submit evaluation'} <Check size={15} /></button></form>}
      </article>;
    })}</div> : <div className="recruiter-empty surface"><CalendarDays size={23} /><h2>{interviews.length ? 'No current interviews' : 'No interviews assigned yet'}</h2><p>{interviews.length ? 'Cancelled interviews are hidden. Turn on “Show cancelled interviews” to review them.' : 'When a recruiter assigns you to an interview, its details will appear here.'}</p></div>}
  </div>;
}
