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
});
