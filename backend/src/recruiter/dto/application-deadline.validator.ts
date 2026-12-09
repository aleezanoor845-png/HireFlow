import { ValidatorConstraint, type ValidatorConstraintInterface } from 'class-validator';

function currentCalendarDate() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
}

@ValidatorConstraint({ name: 'applicationDeadlineNotPast', async: false })
export class isValidApplicationDeadline implements ValidatorConstraintInterface {
  validate(value: unknown) {
    if (value === null || value === undefined || value === '') return true;
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const parsed = new Date(`${value}T00:00:00.000Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return false;
    return value >= currentCalendarDate();
  }

  defaultMessage() {
    return 'Application deadline must be today or a future date.';
  }
}
