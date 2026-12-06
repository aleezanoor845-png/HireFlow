import { ConflictException, NotFoundException } from '@nestjs/common';
import { InterviewsService } from './interviews.service';
import { USER_ROLES, USER_STATUSES } from '../common/roles';

describe('InterviewsService', () => {
  const memberships = { findOneBy: jest.fn() };
  const users = { find: jest.fn() };
  const assignments = { findOneBy: jest.fn() };
  const interviews = { findOneBy: jest.fn() };
  const evaluations = { create: jest.fn((value) => value), save: jest.fn(), find: jest.fn() };
  const service = new InterviewsService(
    {} as never,
    interviews as never,
    assignments as never,
    evaluations as never,
    memberships as never,
    users as never,
    {} as never,
  );

  beforeEach(() => jest.clearAllMocks());

  it('lists only active users with the interviewer role', async () => {
    users.find.mockResolvedValue([]);
    await service.listInterviewers();
    expect(users.find).toHaveBeenCalledWith(expect.objectContaining({
      where: { role: USER_ROLES.INTERVIEWER, status: USER_STATUSES.ACTIVE },
    }));
  });

  it('rejects same-day interview scheduling and accepts a future local calendar day', () => {
    const offsetMinutes = 5 * 60;
    const localToday = new Date(Date.now() + offsetMinutes * 60_000).toISOString().slice(0, 10);
    expect(() => (service as any).parseFutureStart(`${localToday}T23:59:00+05:00`))
      .toThrow(new ConflictException('Choose an interview date starting tomorrow.'));
    const localTomorrow = new Date(Date.now() + offsetMinutes * 60_000 + 24 * 60 * 60_000).toISOString().slice(0, 10);
    expect((service as any).parseFutureStart(`${localTomorrow}T23:59:00+05:00`)).toBeInstanceOf(Date);
  });

  it('does not expose an interview that is not assigned to the requester', async () => {
    assignments.findOneBy.mockResolvedValue(null);
    await expect(service.submitEvaluation('user-2', 'interview-1', { overallScore: 4, feedback: 'Strong answer.' }))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(interviews.findOneBy).not.toHaveBeenCalled();
    expect(evaluations.save).not.toHaveBeenCalled();
  });

  it('does not accept an evaluation before the interview is complete', async () => {
    assignments.findOneBy.mockResolvedValue({ interviewId: 'interview-1', interviewerUserId: 'user-1' });
    interviews.findOneBy.mockResolvedValue({ id: 'interview-1', status: 'SCHEDULED' });
    await expect(service.submitEvaluation('user-1', 'interview-1', { overallScore: 4, feedback: 'Strong answer.' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(evaluations.save).not.toHaveBeenCalled();
  });

  it('saves evaluation under the authenticated interviewer identity', async () => {
    assignments.findOneBy.mockResolvedValue({ interviewId: 'interview-1', interviewerUserId: 'user-1' });
    interviews.findOneBy.mockResolvedValue({ id: 'interview-1', status: 'COMPLETED' });
    evaluations.save.mockResolvedValue({ id: 'evaluation-1', submittedAt: new Date('2026-12-04T12:00:00Z'), overallScore: 5, feedback: 'Clear examples.' });
    const result = await service.submitEvaluation('user-1', 'interview-1', { overallScore: 5, feedback: ' Clear examples. ' });
    expect(evaluations.create).toHaveBeenCalledWith(expect.objectContaining({
      interviewId: 'interview-1', interviewerUserId: 'user-1', overallScore: 5, feedback: 'Clear examples.',
    }));
    expect(result).toEqual(expect.objectContaining({ id: 'evaluation-1', overallScore: 5 }));
  });
});
