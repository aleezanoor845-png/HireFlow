import 'reflect-metadata';
import { validate } from 'class-validator';
import { CreateJobDto } from './create-job.dto';

function job(title: string, location: string) {
  return Object.assign(new CreateJobDto(), {
    title,
    description: 'Build and improve accessible product features with a collaborative engineering team.',
    location,
    employmentType: 'FULL_TIME',
    workMode: 'HYBRID',
  });
}

function jobWithDeadline(deadline: string) {
  return Object.assign(job('Senior Frontend Developer', 'Islamabad'), { deadline });
}

describe('CreateJobDto', () => {
  it('rejects placeholder titles and locations made only from digits', async () => {
    expect((await validate(job('mmmm', 'Islamabad'))).map((error) => error.property)).toContain('title');
    expect((await validate(job('Software Engineer', '12345'))).map((error) => error.property)).toContain('location');
  });

  it('accepts a meaningful title and a custom city or region', async () => {
    expect(await validate(job('Senior Frontend Developer', 'Rawalpindi, Pakistan'))).toHaveLength(0);
  });

  it('accepts location formats that include common sector numbers', async () => {
    expect(await validate(job('Senior Frontend Developer', 'H-11, Islamabad'))).toHaveLength(0);
  });

  it('rejects locations with too few letters or unsupported symbols', async () => {
    expect((await validate(job('Senior Frontend Developer', 'm2'))).map((error) => error.property)).toContain('location');
    expect((await validate(job('Senior Frontend Developer', '78!'))).map((error) => error.property)).toContain('location');
  });

  it('allows a deadline today or in the future and rejects past calendar dates', async () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
    const yesterdayDate = new Date(`${today}T00:00:00.000Z`);
    yesterdayDate.setUTCDate(yesterdayDate.getUTCDate() - 1);
    const yesterday = yesterdayDate.toISOString().slice(0, 10);
    const tomorrowDate = new Date(`${today}T00:00:00.000Z`);
    tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
    const tomorrow = tomorrowDate.toISOString().slice(0, 10);
    expect((await validate(jobWithDeadline(today))).map((error) => error.property)).not.toContain('deadline');
    expect((await validate(jobWithDeadline(tomorrow))).map((error) => error.property)).not.toContain('deadline');
    expect((await validate(jobWithDeadline(yesterday))).map((error) => error.property)).toContain('deadline');
  });
});
