import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, Clock3, MapPin, Video } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { EmptyState, LoadingState, Notice, PageHeading } from '../components/Ui';
import { candidateApi } from '../services/api';
import type { CandidateInterview } from '../types';
import {
  formatInterviewCalendarDate,
  formatInterviewCalendarMonth,
  formatInterviewTime,
  interviewCalendarDateKey,
  interviewDateKey,
  interviewDateParts,
  interviewMonthKey,
} from '../../../utils/interview-time';

export function InterviewsPage() {
  const [searchParams] = useSearchParams();
  const [interviews, setInterviews] = useState<CandidateInterview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reason, setReason] = useState<Record<string, string>>({});
  const [monthOffset, setMonthOffset] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    candidateApi.interviews()
      .then((value) => alive && setInterviews(value))
      .catch((cause: Error) => alive && setError(cause.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, []);

  const todayKey = interviewDateKey(new Date());
  const todayParts = interviewDateParts(new Date());
  const monthDate = useMemo(
    () => new Date(Date.UTC(todayParts.year, todayParts.month - 1 + monthOffset, 1)),
    [todayParts.year, todayParts.month, monthOffset],
  );
  const calendarYear = monthDate.getUTCFullYear();
  const calendarMonth = monthDate.getUTCMonth() + 1;
  const calendarMonthKey = `${calendarYear}-${String(calendarMonth).padStart(2, '0')}`;
  const monthEvents = interviews.filter((event) => interviewMonthKey(event.startsAt) === calendarMonthKey);
  const firstDay = (monthDate.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(calendarYear, calendarMonth, 0)).getUTCDate();
  const upcomingScheduledEvents = monthEvents.filter(
    (event) => event.status === 'Scheduled' && new Date(event.startsAt).getTime() >= Date.now(),
  );
  const eventDateKeys = new Set(upcomingScheduledEvents.map((event) => interviewDateKey(event.startsAt)));
  const selectedEvents = selectedDate
    ? monthEvents.filter((event) => interviewDateKey(event.startsAt) === selectedDate)
    : monthEvents;
  const directEvent = interviews.find((event) => event.id === searchParams.get('open'));
  const displayedEvents = directEvent && !selectedEvents.some((event) => event.id === directEvent.id) ? [...selectedEvents, directEvent] : selectedEvents;
  const agendaHeading = selectedDate
    ? formatInterviewCalendarDate(selectedDate, { month: 'long', day: 'numeric' })
    : 'This month';

  function changeMonth(offset: number) {
    setMonthOffset(offset);
    setSelectedDate(null);
  }

  async function respond(event: FormEvent, interview: CandidateInterview, availability: 'ATTENDING' | 'DECLINED') {
    event.preventDefault();
    setError('');
    setNotice('');
    try {
      await candidateApi.respondToInterview(interview.id, {
        availability,
        ...(availability === 'DECLINED' ? { reason: reason[interview.id] } : {}),
      });
      setInterviews(await candidateApi.interviews());
      setNotice('Your interview response was saved and shared with the hiring team.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your response could not be saved.');
    }
  }

  return <div className="interviews-page">
    <PageHeading eyebrow="The next conversation" title="Interview calendar" subtitle="See scheduled interviews and the roles connected to each conversation." action={<Link className="button button-secondary" to="/applications"><ArrowLeft size={15} />Applications</Link>} />
    {error && <Notice tone="error">{error}</Notice>}
    {notice && <Notice>{notice}</Notice>}
    {loading ? <LoadingState label="Checking your interview schedule…" /> : <div className="calendar-layout">
      <section className="surface month-calendar">
        <div className="calendar-heading">
          <div><span className="eyebrow">YOUR SCHEDULE</span><h2>{formatInterviewCalendarMonth(calendarYear, calendarMonth)}</h2></div>
          <div className="month-controls">
            <button type="button" className="icon-button" onClick={() => changeMonth(monthOffset - 1)} aria-label="Previous month"><ArrowLeft size={16} /></button>
            <button type="button" className="icon-button" onClick={() => changeMonth(0)}>Today</button>
            <button type="button" className="icon-button" onClick={() => changeMonth(monthOffset + 1)} aria-label="Next month"><ArrowRight size={16} /></button>
          </div>
        </div>
        <div className="calendar-grid" aria-label="Interview month calendar">
          <div className="weekday-row" aria-hidden="true">{['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((day) => <span key={day}>{day}</span>)}</div>
          <div className="calendar-days">
            {Array.from({ length: firstDay }, (_, index) => <span className="calendar-day empty" key={`empty-${index}`} aria-hidden="true" />)}
            {Array.from({ length: daysInMonth }, (_, index) => {
              const day = index + 1;
              const dateKey = interviewCalendarDateKey(calendarYear, calendarMonth, day);
              const isToday = dateKey === todayKey;
              const hasEvent = eventDateKeys.has(dateKey);
              const isSelected = selectedDate === dateKey;
              const dateLabel = formatInterviewCalendarDate(dateKey, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
              return <button type="button" className={`calendar-day ${isToday ? 'today' : ''} ${hasEvent ? 'has-event' : ''} ${isSelected ? 'selected' : ''}`} key={dateKey} aria-label={`${dateLabel}${hasEvent ? ', upcoming interview scheduled' : ''}`} aria-pressed={isSelected} onClick={() => setSelectedDate(isSelected ? null : dateKey)}><span>{day}</span>{hasEvent && <i aria-hidden="true" />}</button>;
            })}
          </div>
        </div>
        <div className="calendar-legend"><span><i className="today-dot" />Today</span><span><i className="event-dot" />Upcoming interview</span><small>Select a date to review interviews. Times are shown in Asia/Karachi.</small></div>
      </section>
      <aside className="calendar-agenda surface">
        <div className="agenda-title"><div><span className="eyebrow">{directEvent ? 'NOTIFICATION DETAIL' : selectedDate ? 'SELECTED DAY' : 'THIS MONTH'}</span><h2>{directEvent ? 'Interview invitation' : agendaHeading}</h2></div><span className="agenda-count">{displayedEvents.length}</span></div>
        {selectedDate && <button type="button" className="text-action clear-date-filter" onClick={() => setSelectedDate(null)}>Show the whole month</button>}
        {displayedEvents.length ? displayedEvents.map((event) => {
          const dateKey = interviewDateKey(event.startsAt);
          const parts = interviewDateParts(event.startsAt);
          const start = new Date(event.startsAt);
          const end = new Date(start.getTime() + event.durationMinutes * 60_000);
          return <article className="agenda-event" key={event.id}>
            <div className="agenda-date"><span>{formatInterviewCalendarDate(dateKey, { month: 'short' })}</span><strong>{parts.day}</strong></div>
            <div className="agenda-copy">
              <strong>{event.jobTitle}</strong><span>{event.companyName}</span>
              <small><Clock3 size={13} />{formatInterviewTime(start)}–{formatInterviewTime(end)} · {event.durationMinutes} min</small>
              <small>{event.interviewType.toLowerCase().includes('video') ? <Video size={13} /> : <MapPin size={13} />}{event.interviewType} · <span className={`agenda-status agenda-status-${event.status.toLowerCase().replaceAll(' ', '-')}`}>{event.status}</span></small>
              {event.location && <small><MapPin size={13} />{event.location}</small>}
              {event.interviewers.length > 0 && <small>With {event.interviewers.join(', ')}</small>}
              <details className="candidate-interview-details">
                <summary>View interview details</summary>
                <p><strong>Interviewer{event.interviewers.length === 1 ? '' : 's'}:</strong> {event.interviewers.join(', ') || 'To be confirmed'}</p>
                <p><strong>Attendance:</strong> {event.status === 'Completed' && event.attendanceOutcome === 'PENDING' ? 'Not separately recorded (completed before attendance tracking)' : event.attendanceOutcome.replaceAll('_', ' ').toLowerCase()}</p>
                {event.cancellationReason && <p><strong>Cancellation reason:</strong> {event.cancellationReason}</p>}
                {event.candidateResponseReason && <p><strong>Your response:</strong> {event.candidateResponseReason}</p>}
                {event.meetingUrl && <a className="text-action" href={event.meetingUrl} target="_blank" rel="noopener noreferrer">Open meeting link <ArrowRight size={13} /></a>}
              </details>
              {event.status === 'Scheduled' && start.getTime() > Date.now() && <div className="candidate-interview-response">
                <p>Your response: {event.candidateAvailability === 'PENDING' ? 'Not yet provided' : event.candidateAvailability === 'ATTENDING' ? 'You will attend' : 'Cannot attend'}</p>
                {event.candidateAvailability === 'PENDING' && <>
                  <button type="button" className="button button-secondary" onClick={(formEvent) => void respond(formEvent as unknown as FormEvent, event, 'ATTENDING')}>I will attend</button>
                  <form onSubmit={(formEvent) => void respond(formEvent, event, 'DECLINED')}><label>Cannot attend? Share a reason<textarea required minLength={5} maxLength={1000} value={reason[event.id] ?? ''} onChange={(changeEvent) => setReason((current) => ({ ...current, [event.id]: changeEvent.target.value }))} /></label><button className="button button-secondary">I cannot attend</button></form>
                </>}
              </div>}
              {event.meetingUrl && <a className="text-action" href={event.meetingUrl} target="_blank" rel="noopener noreferrer">Open meeting link <ArrowRight size={13} /></a>}
            </div>
          </article>;
        }) : <EmptyState title={selectedDate ? 'No interview that day' : 'A little open water'} body={selectedDate ? 'Choose another date or show the whole month to review your schedule.' : 'No interviews are scheduled for this month. New invitations will appear here.'} action={!selectedDate && <Link className="text-action" to="/applications">View application progress <ArrowRight size={14} /></Link>} />}
        <div className="agenda-foot"><CalendarDays size={15} />Your schedule updates when an interview is arranged.</div>
      </aside>
    </div>}
  </div>;
}
