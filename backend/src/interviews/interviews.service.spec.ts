import { ConflictException, NotFoundException } from '@nestjs/common';
import { InterviewsService } from './interviews.service';
import { USER_ROLES, USER_STATUSES } from '../common/roles';
import { Interview } from './entities/interview.entity';

describe('InterviewsService', () => {
  const dataSource = { transaction: jest.fn() };
  const memberships = { findOneBy: jest.fn() };
  const users = { find: jest.fn() };
  const assignments = { findOneBy: jest.fn(), find: jest.fn() };
  const interviews = { findOneBy: jest.fn(), save: jest.fn(), createQueryBuilder: jest.fn() };
  const evaluations = { create: jest.fn((value) => value), save: jest.fn(), find: jest.fn() };
  const kits = { find: jest.fn(), findOneBy: jest.fn(), create: jest.fn((value) => value), save: jest.fn() };
  const questionTemplates = { createQueryBuilder: jest.fn() };
  const service = new InterviewsService(
    dataSource as never,
    interviews as never,
    assignments as never,
    evaluations as never,
    memberships as never,
    users as never,
    {} as never,
    kits as never,
    questionTemplates as never,
  );

  beforeEach(() => jest.clearAllMocks());

  function queryBuilder<T>(result: T) {
    const builder: any = {};
    for (const method of ['innerJoin', 'where', 'setLock', 'orderBy', 'addOrderBy', 'select', 'andWhere']) {
      builder[method] = jest.fn(() => builder);
    }
    builder.getOne = jest.fn().mockResolvedValue(result);
    builder.getRawMany = jest.fn().mockResolvedValue(result);
    return builder;
  }

  function configureUpdate(interview: any) {
    memberships.findOneBy.mockResolvedValue({ userId: 'recruiter-1', companyId: 'company-1' });
    const interviewRepository = {
      createQueryBuilder: jest.fn(() => queryBuilder(interview)),
      save: jest.fn(async (value) => value),
    };
    const assignmentRepository = { find: jest.fn().mockResolvedValue([]) };
    const manager = {
      query: jest.fn().mockResolvedValue([]),
      getRepository: jest.fn((entity: unknown) => entity === Interview ? interviewRepository : assignmentRepository),
    };
    dataSource.transaction.mockImplementation(async (callback: (manager: any) => Promise<unknown>) => callback(manager));
    const row = { id: interview.id, startsAt: interview.startsAt };
    interviews.createQueryBuilder.mockReturnValue(queryBuilder([row]));
    assignments.find.mockResolvedValue([]);
    evaluations.find.mockResolvedValue([]);
    users.find.mockResolvedValue([]);
    return { interviewRepository, manager };
  }

  it('lists only active users with the interviewer role', async () => {
    users.find.mockResolvedValue([]);
    await service.listInterviewers();
    expect(users.find).toHaveBeenCalledWith(expect.objectContaining({
      where: { role: USER_ROLES.INTERVIEWER, status: USER_STATUSES.ACTIVE },
    }));
  });

  it('allows a future start time later today and rejects a time that has passed', () => {
    const laterToday = new Date(Date.now() + 60 * 60_000);
    expect((service as any).parseFutureStart(laterToday.toISOString())).toEqual(laterToday);
    expect(() => (service as any).parseFutureStart(new Date(Date.now() - 60_000).toISOString()))
      .toThrow(new ConflictException('Choose an interview start time in the future.'));
  });

  it('does not expose an interview that is not assigned to the requester', async () => {
    assignments.findOneBy.mockResolvedValue(null);
    await expect(service.submitEvaluation('user-2', 'interview-1', { overallScore: 4, feedback: 'Strong answer.' }))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(interviews.findOneBy).not.toHaveBeenCalled();
    expect(evaluations.save).not.toHaveBeenCalled();
  });

  it('locks candidate responses and emits one event only when a response actually changes', async () => {
    const interview = {
      id: 'interview-1', applicationId: 'application-1', status: 'SCHEDULED', startsAt: new Date(Date.now() + 60 * 60_000),
      candidateAvailability: 'PENDING', candidateResponseReason: null, candidateResponseMessage: null,
    };
    const repositoryQuery = () => queryBuilder(interview);
    const interviewRepository = {
      createQueryBuilder: jest.fn(repositoryQuery),
      save: jest.fn(async (value) => { value.updatedAt = new Date('2026-12-13T12:00:00Z'); return value; }),
    };
    const manager = {
      getRepository: jest.fn(() => interviewRepository),
      query: jest.fn(async (sql: string) => sql.includes('SELECT DISTINCT membership.user_id') ? [{ userId: 'recruiter-1' }] : []),
    };
    dataSource.transaction.mockImplementation(async (callback: (manager: any) => Promise<unknown>) => callback(manager));

    await service.respondAsCandidate('candidate-1', 'interview-1', { availability: 'ATTENDING' });
    await service.respondAsCandidate('candidate-1', 'interview-1', { availability: 'ATTENDING' });

    expect(interviewRepository.createQueryBuilder.mock.results[0].value.setLock).toHaveBeenCalledWith('pessimistic_write', undefined, ['interview']);
    expect(interviewRepository.save).toHaveBeenCalledTimes(1);
    expect(manager.query.mock.calls.filter(([sql]) => String(sql).includes('INSERT INTO notifications'))).toHaveLength(1);
  });

  it('does not accept an evaluation before the interview is complete', async () => {
    assignments.findOneBy.mockResolvedValue({ interviewId: 'interview-1', interviewerUserId: 'user-1' });
    interviews.findOneBy.mockResolvedValue({ id: 'interview-1', status: 'SCHEDULED' });
    await expect(service.submitEvaluation('user-1', 'interview-1', { overallScore: 4, feedback: 'Strong answer.' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(evaluations.save).not.toHaveBeenCalled();
  });

  it('does not accept an evaluation for a legacy completed interview without recorded attendance', async () => {
    assignments.findOneBy.mockResolvedValue({ interviewId: 'interview-1', interviewerUserId: 'user-1' });
    interviews.findOneBy.mockResolvedValue({ id: 'interview-1', status: 'COMPLETED', attendanceOutcome: 'PENDING' });
    await expect(service.submitEvaluation('user-1', 'interview-1', { overallScore: 4, feedback: 'Strong answer.' }))
      .rejects.toThrow('Record that the candidate attended and the interview was completed before submitting an evaluation.');
    expect(evaluations.save).not.toHaveBeenCalled();
  });

  it('saves evaluation under the authenticated interviewer identity', async () => {
    assignments.findOneBy.mockResolvedValue({ interviewId: 'interview-1', interviewerUserId: 'user-1' });
    interviews.findOneBy.mockResolvedValue({ id: 'interview-1', status: 'COMPLETED', attendanceOutcome: 'ATTENDED' });
    evaluations.save.mockResolvedValue({ id: 'evaluation-1', submittedAt: new Date('2026-12-04T12:00:00Z'), overallScore: 5, feedback: 'Clear examples.' });
    const evaluationManager = { getRepository: jest.fn(() => evaluations), query: jest.fn().mockResolvedValue([]) };
    dataSource.transaction.mockImplementationOnce(async (callback: (manager: any) => Promise<unknown>) => callback(evaluationManager));
    const result = await service.submitEvaluation('user-1', 'interview-1', { overallScore: 5, feedback: ' Clear examples. ' });
    expect(evaluations.create).toHaveBeenCalledWith(expect.objectContaining({
      interviewId: 'interview-1', interviewerUserId: 'user-1', overallScore: 5, feedback: 'Clear examples.',
    }));
    expect(result).toEqual(expect.objectContaining({ id: 'evaluation-1', overallScore: 5 }));
  });

  it('records attendance only for an assigned interviewer and saves the authenticated identity', async () => {
    const interview = { id: 'interview-1', status: 'SCHEDULED', attendanceOutcome: 'PENDING', startsAt: new Date(Date.now() - 60_000) };
    const attendanceQuery = queryBuilder(interview);
    const interviewRepository = { createQueryBuilder: jest.fn(() => attendanceQuery), save: jest.fn(async (value) => value) };
    const assignmentRepository = { findOneBy: jest.fn().mockResolvedValue({ interviewId: 'interview-1', interviewerUserId: 'user-1' }) };
    const manager = { query: jest.fn().mockResolvedValue([]), getRepository: jest.fn((entity: unknown) => entity === Interview ? interviewRepository : assignmentRepository) };
    dataSource.transaction.mockImplementation(async (callback: (manager: any) => Promise<unknown>) => callback(manager));
    const result = await service.recordAttendance('user-1', 'interview-1', 'ATTENDED');
    expect(attendanceQuery.setLock).toHaveBeenCalledWith('pessimistic_write');
    expect(interviewRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      id: 'interview-1', status: 'COMPLETED', attendanceOutcome: 'ATTENDED', attendanceRecordedByUserId: 'user-1',
    }));
    expect(result).toMatchObject({ status: 'COMPLETED', attendanceOutcome: 'ATTENDED' });
  });

  it('does not allow attendance to be recorded before the interview starts', async () => {
    const interview = { id: 'interview-1', status: 'SCHEDULED', attendanceOutcome: 'PENDING', startsAt: new Date(Date.now() + 60 * 60_000) };
    const attendanceQuery = queryBuilder(interview);
    const interviewRepository = { createQueryBuilder: jest.fn(() => attendanceQuery), save: jest.fn() };
    const assignmentRepository = { findOneBy: jest.fn().mockResolvedValue({ interviewId: 'interview-1', interviewerUserId: 'user-1' }) };
    const manager = { query: jest.fn().mockResolvedValue([]), getRepository: jest.fn((entity: unknown) => entity === Interview ? interviewRepository : assignmentRepository) };
    dataSource.transaction.mockImplementation(async (callback: (manager: any) => Promise<unknown>) => callback(manager));
    await expect(service.recordAttendance('user-1', 'interview-1', 'ATTENDED')).rejects.toBeInstanceOf(ConflictException);
    expect(interviewRepository.save).not.toHaveBeenCalled();
  });

  it.each([
    ['COMPLETED', 'SCHEDULED'], ['COMPLETED', 'CANCELLED'], ['COMPLETED', 'NO_SHOW'],
    ['NO_SHOW', 'SCHEDULED'], ['NO_SHOW', 'CANCELLED'], ['NO_SHOW', 'COMPLETED'],
    ['CANCELLED', 'SCHEDULED'], ['CANCELLED', 'COMPLETED'], ['CANCELLED', 'NO_SHOW'],
  ] as const)('blocks terminal transition from %s to %s', async (currentStatus, nextStatus) => {
    const interview = {
      id: 'interview-1', status: currentStatus, startsAt: new Date('2099-01-01T12:00:00Z'), durationMinutes: 45,
      interviewType: 'PHONE', location: null, meetingUrl: null, attendanceOutcome: 'PENDING',
    };
    const { interviewRepository } = configureUpdate(interview);
    await expect(service.update('recruiter-1', 'company-1', 'interview-1', { status: nextStatus }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(interviewRepository.save).not.toHaveBeenCalled();
  });

  it.each(['COMPLETED', 'NO_SHOW', 'CANCELLED'] as const)('blocks schedule changes after %s', async (status) => {
    const interview = {
      id: 'interview-1', status, startsAt: new Date('2099-01-01T12:00:00Z'), durationMinutes: 45,
      interviewType: 'PHONE', location: null, meetingUrl: null, attendanceOutcome: 'PENDING',
    };
    const { interviewRepository } = configureUpdate(interview);
    await expect(service.update('recruiter-1', 'company-1', 'interview-1', {
      startsAt: '2099-01-02T12:00:00Z',
    })).rejects.toBeInstanceOf(ConflictException);
    expect(interviewRepository.save).not.toHaveBeenCalled();
  });

  it('allows a scheduled interview to be rescheduled and resets candidate availability', async () => {
    const interview = {
      id: 'interview-1', status: 'SCHEDULED', startsAt: new Date('2099-01-01T12:00:00Z'), durationMinutes: 45,
      interviewType: 'PHONE', location: null, meetingUrl: null, candidateAvailability: 'ATTENDING',
      candidateResponseReason: null, candidateResponseMessage: 'Confirmed', attendanceOutcome: 'PENDING',
    };
    const { interviewRepository } = configureUpdate(interview);
    await service.update('recruiter-1', 'company-1', 'interview-1', { startsAt: '2099-01-02T12:00:00Z' });
    expect(interviewRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      status: 'SCHEDULED', startsAt: new Date('2099-01-02T12:00:00Z'), candidateAvailability: 'PENDING',
      candidateResponseMessage: null,
    }));
  });

  it('allows a scheduled interview to be cancelled without changing its pending attendance state', async () => {
    const interview = {
      id: 'interview-1', status: 'SCHEDULED', startsAt: new Date('2099-01-01T12:00:00Z'), durationMinutes: 45,
      interviewType: 'PHONE', location: null, meetingUrl: null, attendanceOutcome: 'PENDING',
    };
    const { interviewRepository } = configureUpdate(interview);
    await service.update('recruiter-1', 'company-1', 'interview-1', { status: 'CANCELLED', cancellationReason: 'Recruiter unavailable' });
    expect(interviewRepository.save).toHaveBeenCalledWith(expect.objectContaining({
      status: 'CANCELLED', attendanceOutcome: 'PENDING', cancellationReason: 'Recruiter unavailable',
    }));
  });

  it('does not allow evaluations when an interview is marked no-show', async () => {
    assignments.findOneBy.mockResolvedValue({ interviewId: 'interview-1', interviewerUserId: 'user-1' });
    interviews.findOneBy.mockResolvedValue({ id: 'interview-1', status: 'NO_SHOW', attendanceOutcome: 'NO_SHOW' });
    await expect(service.submitEvaluation('user-1', 'interview-1', { overallScore: 4, feedback: 'Strong answer.' }))
      .rejects.toBeInstanceOf(ConflictException);
    expect(evaluations.save).not.toHaveBeenCalled();
  });
});
