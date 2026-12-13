export const INTERVIEW_TIME_ZONE = 'Asia/Karachi';

export type InterviewDateParts = { year: number; month: number; day: number };

export function interviewDateParts(value: Date | string): InterviewDateParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: INTERVIEW_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(value));
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return { year: Number(values.year), month: Number(values.month), day: Number(values.day) };
}

export function interviewDateKey(value: Date | string) {
  const { year, month, day } = interviewDateParts(value);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function interviewCalendarDateKey(year: number, month: number, day: number) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatKarachiDateOnly(value: string) {
  const [year, month, day] = value.split('-').map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, day)));
}

export function interviewMonthKey(value: Date | string) {
  const { year, month } = interviewDateParts(value);
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatInterviewDateTime(value: Date | string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: INTERVIEW_TIME_ZONE,
  }).format(new Date(value));
}

export function formatInterviewTime(value: Date | string) {
  return new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: INTERVIEW_TIME_ZONE,
  }).format(new Date(value));
}

export function formatInterviewCalendarMonth(year: number, month: number) {
  return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, 1)));
}

export function formatInterviewCalendarDate(value: string, options: Intl.DateTimeFormatOptions) {
  const [year, month, day] = value.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' })
    .format(new Date(Date.UTC(year, month - 1, day)));
}
