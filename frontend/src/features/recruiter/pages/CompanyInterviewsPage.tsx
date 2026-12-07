import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, CalendarDays, Check, MapPin, Video } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { recruiterApi, type Application, type CompanyInterview, type InterviewerOption } from '../services/api';

function localDateTimeValue(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function firstSchedulableDateTime() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(0, 0, 0, 0);
  return localDateTimeValue(tomorrow);
}

function defaultInterviewStart() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(10, 0, 0, 0);
  return localDateTimeValue(tomorrow);
}

function localDateTimeWithOffset(value: string) {
  const date = new Date(value);
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const hours = String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0');
  const minutes = String(Math.abs(offset) % 60).padStart(2, '0');
  return `${value}:00${sign}${hours}:${minutes}`;
}

export function CompanyInterviewsPage() {
  const { companyId = '' } = useParams();
  const [searchParams] = useSearchParams();
  const requestedApplicationId = searchParams.get('applicationId') ?? '';
  const [applications, setApplications] = useState<Application[]>([]);
  const [interviewers, setInterviewers] = useState<InterviewerOption[]>([]);
  const [interviews, setInterviews] = useState<CompanyInterview[]>([]);
  const [applicationId, setApplicationId] = useState(requestedApplicationId);
  const [startsAt, setStartsAt] = useState(defaultInterviewStart);
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [interviewType, setInterviewType] = useState<'VIDEO' | 'PHONE' | 'ONSITE'>('VIDEO');
  const [meetingUrl, setMeetingUrl] = useState('');
  const [location, setLocation] = useState('');
  const [selectedInterviewers, setSelectedInterviewers] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [reschedulingId, setReschedulingId] = useState('');
  const [rescheduleStartsAt, setRescheduleStartsAt] = useState('');
  const [rescheduleDuration, setRescheduleDuration] = useState(45);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [cancellingId, setCancellingId] = useState('');
  const [cancellationReason, setCancellationReason] = useState('');

  async function load() {
    setLoading(true);
    try {
      const [applicationRows, interviewerRows, interviewRows] = await Promise.all([
        recruiterApi.applications(companyId), recruiterApi.interviewers(), recruiterApi.interviews(companyId),
      ]);
      const schedulableApplications = applicationRows.filter((item) => ['SHORTLISTED', 'INTERVIEW_SCHEDULED'].includes(item.status));
      setApplications(schedulableApplications);
      setApplicationId((current) => schedulableApplications.some((item) => item.id === requestedApplicationId)
        ? requestedApplicationId
        : schedulableApplications.some((item) => item.id === current) ? current : '');
      setInterviewers(interviewerRows);
      setInterviews(interviewRows);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Interview information could not be loaded.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void load(); }, [companyId, requestedApplicationId]);

  async function schedule(event: FormEvent) {
    event.preventDefault();
    if (!applicationId || !selectedInterviewers.length) {
      setError('Choose an application and at least one interviewer.');
      return;
    }
    if (startsAt.slice(0, 10) < firstSchedulableDateTime().slice(0, 10)) {
      setError('Choose an interview date starting tomorrow.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await recruiterApi.scheduleInterview(companyId, applicationId, {
        startsAt: localDateTimeWithOffset(startsAt), durationMinutes, interviewType,
        meetingUrl: interviewType === 'VIDEO' ? meetingUrl : undefined,
        location: interviewType === 'ONSITE' ? location : undefined,
        interviewerIds: selectedInterviewers,
      });
      setNotice('Interview scheduled and interviewers assigned.');
      setMeetingUrl('');
      setLocation('');
      setSelectedInterviewers([]);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Interview could not be scheduled.');
    } finally {
      setBusy(false);
    }
  }

  async function setStatus(interview: CompanyInterview, status: 'CANCELLED') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await recruiterApi.updateInterview(companyId, interview.id, { status, cancellationReason: cancellationReason.trim() || null });
      setNotice('Interview cancelled. The reason is visible to the candidate and interviewers.');
      setCancellingId(''); setCancellationReason('');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Interview status could not be updated.');
    } finally {
      setBusy(false);
    }
  }

  async function reschedule(event: FormEvent, interview: CompanyInterview) {
    event.preventDefault();
    const startsAtValue = new Date(rescheduleStartsAt);
    if (!Number.isFinite(startsAtValue.getTime()) || rescheduleStartsAt.slice(0, 10) < firstSchedulableDateTime().slice(0, 10)) {
      setError('Choose an interview date starting tomorrow.');
      return;
    }
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await recruiterApi.updateInterview(companyId, interview.id, {
        startsAt: localDateTimeWithOffset(rescheduleStartsAt), durationMinutes: rescheduleDuration,
      });
      setReschedulingId('');
      setNotice('Interview time updated. Existing interviewer assignments were kept.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Interview could not be rescheduled.');
    } finally {
      setBusy(false);
    }
  }

  return <div className="recruiter-page">
    <Link className="recruiter-back-link" to={`/recruiter/companies/${companyId}`}><ArrowLeft size={15} /> Company workspace</Link>
    <div className="recruiter-page-heading"><div><span className="eyebrow">CONVERSATIONS WITH CARE</span><h1>Interview schedule</h1><p>Arrange the next step for an application and give each interviewer a clear assignment.</p></div></div>
    {error && <div className="recruiter-error" role="alert">{error}</div>}
    {notice && <div className="interview-success" role="status"><Check size={16} />{notice}</div>}
    <section className="surface interview-schedule-panel">
      <div className="recruiter-section-heading"><div><span className="eyebrow">NEW INTERVIEW</span><h2>Set a time and place</h2></div><CalendarDays size={21} /></div>
      <form className="interview-schedule-form" onSubmit={(event) => void schedule(event)}>
        <label>Application<select required value={applicationId} onChange={(event) => setApplicationId(event.target.value)}><option value="">Choose an applicant</option>{applications.map((application) => <option key={application.id} value={application.id}>{application.candidateName || 'Candidate'} · {application.jobTitle}</option>)}</select></label>
        <label>Start date and time<input required type="datetime-local" min={firstSchedulableDateTime()} value={startsAt} onChange={(event) => setStartsAt(event.target.value)} /></label>
        <label>Duration<select value={durationMinutes} onChange={(event) => setDurationMinutes(Number(event.target.value))}><option value={30}>30 minutes</option><option value={45}>45 minutes</option><option value={60}>1 hour</option><option value={90}>1.5 hours</option><option value={120}>2 hours</option></select></label>
        <label>Interview type<select value={interviewType} onChange={(event) => setInterviewType(event.target.value as typeof interviewType)}><option value="VIDEO">Video</option><option value="PHONE">Phone</option><option value="ONSITE">On-site</option></select></label>
        {interviewType === 'VIDEO' && <label className="interview-wide-field">Secure meeting link<input type="url" required value={meetingUrl} onChange={(event) => setMeetingUrl(event.target.value)} placeholder="https://…" /></label>}
        {interviewType === 'ONSITE' && <label className="interview-wide-field">Interview location<input required value={location} onChange={(event) => setLocation(event.target.value)} maxLength={240} /></label>}
        <label className="interview-wide-field">Assign interviewers<select required multiple size={Math.min(Math.max(interviewers.length, 2), 5)} value={selectedInterviewers} onChange={(event) => setSelectedInterviewers(Array.from(event.target.selectedOptions, (option) => option.value))}>{interviewers.map((person) => <option key={person.id} value={person.id}>{person.fullName || 'Interviewer'}</option>)}</select><small>Hold Ctrl to select more than one. Only active interviewer accounts are listed.</small></label>
        <div className="interview-form-actions"><button className="button button-primary" disabled={busy || loading || !interviewers.length}>{busy ? 'Saving…' : 'Schedule interview'}</button>{!interviewers.length && <small>There are no active interviewer accounts yet.</small>}</div>
      </form>
    </section>
    <section className="interview-list-section"><div className="recruiter-section-heading"><div><span className="eyebrow">COMPANY CALENDAR</span><h2>Scheduled conversations</h2></div><span className="agenda-count">{interviews.length}</span></div>
      {loading ? <div className="recruiter-empty surface">Loading interview schedule…</div> : interviews.length ? <div className="interview-list">{interviews.map((interview) => <article className="surface interview-card" key={interview.id}>
        <div className="interview-card-date"><span>{new Intl.DateTimeFormat(undefined, { month: 'short' }).format(new Date(interview.startsAt))}</span><strong>{new Date(interview.startsAt).getDate()}</strong></div>
        <div className="interview-card-main"><span className={`job-status status-${interview.status.toLowerCase()}`}>{interview.status.replaceAll('_', ' ')}</span><h3>{interview.candidateName || 'Candidate'} · {interview.jobTitle}</h3><p>{interview.companyName} · {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(interview.startsAt))} · {interview.durationMinutes} min</p><div className="interview-mode-line">{interview.interviewType === 'VIDEO' ? <Video size={14} /> : <MapPin size={14} />}{interview.interviewType}{interview.location ? ` · ${interview.location}` : ''}{interview.meetingUrl && <a href={interview.meetingUrl} target="_blank" rel="noreferrer">Open meeting link</a>}</div><div className="interview-assignee-list">{interview.interviewers.map((person) => <span key={person.id}>{person.fullName || 'Interviewer'}</span>)}</div><p><strong>Candidate response:</strong> {interview.candidateAvailability.replaceAll('_', ' ').toLowerCase()}{interview.candidateResponseReason ? ` · ${interview.candidateResponseReason}` : ''}{interview.candidateResponseMessage ? ` · ${interview.candidateResponseMessage}` : ''}</p><p><strong>Attendance:</strong> {interview.attendanceOutcome.replaceAll('_', ' ').toLowerCase()}</p>{interview.cancellationReason && <p><strong>Cancellation reason:</strong> {interview.cancellationReason}</p>}{interview.evaluations.map((evaluation) => <details className="interview-review-note" key={evaluation.id}><summary>{evaluation.interviewerName || 'Interviewer'} · {evaluation.overallScore}/5 · Evaluation submitted</summary><p>{evaluation.feedback}</p><small>{new Date(evaluation.submittedAt).toLocaleString()}</small></details>)}</div>
        {interview.status === 'SCHEDULED' && <div className="interview-card-actions"><button type="button" className="button button-secondary" disabled={busy} onClick={() => { setReschedulingId(reschedulingId === interview.id ? '' : interview.id); const nextDay = new Date(interview.startsAt); nextDay.setDate(nextDay.getDate() + 1); const earliest = new Date(firstSchedulableDateTime()); setRescheduleStartsAt(localDateTimeValue(new Date(Math.max(nextDay.getTime(), earliest.getTime())))); setRescheduleDuration(interview.durationMinutes); setError(''); }}><CalendarDays size={14} /> Reschedule</button><button type="button" className="text-action" disabled={busy} onClick={() => { setCancellingId(cancellingId === interview.id ? '' : interview.id); setCancellationReason(''); setError(''); }}>Cancel interview</button>{reschedulingId === interview.id && <form className="interview-reschedule-form" onSubmit={(event) => void reschedule(event, interview)}><label>New date and time<input type="datetime-local" required min={firstSchedulableDateTime()} value={rescheduleStartsAt} onChange={(event) => setRescheduleStartsAt(event.target.value)} /></label><label>Duration in minutes<input type="number" required min={15} max={240} step={1} value={rescheduleDuration} onChange={(event) => setRescheduleDuration(Number(event.target.value))} /></label><button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save new time'}</button></form>}{cancellingId === interview.id && <form className="interview-cancel-form" onSubmit={(event) => { event.preventDefault(); void setStatus(interview, 'CANCELLED'); }}><label htmlFor={`cancel-reason-${interview.id}`}>Cancellation reason <span>(optional)</span><textarea id={`cancel-reason-${interview.id}`} rows={3} maxLength={1000} value={cancellationReason} onChange={(event) => setCancellationReason(event.target.value)} placeholder="Share a brief reason with the candidate and interviewers." /></label><div><button className="button button-primary" disabled={busy}>{busy ? 'Cancelling…' : 'Confirm cancellation'}</button><button type="button" className="button button-secondary" disabled={busy} onClick={() => setCancellingId('')}>Keep interview</button></div></form>}</div>}
      </article>)}</div> : <div className="recruiter-empty surface"><CalendarDays size={22} /><h3>No interviews scheduled</h3><p>Once you schedule a conversation for an application, it will appear here.</p></div>}
    </section>
  </div>;
}
