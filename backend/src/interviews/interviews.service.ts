import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { USER_ROLES, USER_STATUSES } from '../common/roles';
import { Application, type ApplicationStatus } from '../recruiter/entities/application.entity';
import { ApplicationStageHistory } from '../recruiter/entities/application-stage-history.entity';
import { CompanyMembership } from '../recruiter/entities/company-membership.entity';
import { Job } from '../recruiter/entities/job.entity';
import { User } from '../users/entities/user.entity';
import { SubmitInterviewEvaluationDto } from './dto/submit-interview-evaluation.dto';
import { ScheduleInterviewDto } from './dto/schedule-interview.dto';
import { UpdateInterviewDto } from './dto/update-interview.dto';
import { InterviewAssignment } from './entities/interview-assignment.entity';
import { InterviewEvaluation } from './entities/interview-evaluation.entity';
import { Interview, type InterviewStatus, type InterviewType } from './entities/interview.entity';
import { CandidateInterviewResponseDto } from './dto/candidate-interview-response.dto';

const terminalApplicationStatuses: ApplicationStatus[] = ['HIRED', 'REJECTED', 'WITHDRAWN'];
const terminalInterviewStatuses: InterviewStatus[] = ['CANCELLED', 'COMPLETED', 'NO_SHOW'];

@Injectable()
export class InterviewsService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @InjectRepository(Interview) private readonly interviews: Repository<Interview>,
    @InjectRepository(InterviewAssignment) private readonly assignments: Repository<InterviewAssignment>,
    @InjectRepository(InterviewEvaluation) private readonly evaluations: Repository<InterviewEvaluation>,
    @InjectRepository(CompanyMembership) private readonly memberships: Repository<CompanyMembership>,
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(ApplicationStageHistory) private readonly history: Repository<ApplicationStageHistory>,
  ) {}

  async listInterviewers() {
    return this.users.find({
      where: { role: USER_ROLES.INTERVIEWER, status: USER_STATUSES.ACTIVE },
      select: { id: true, fullName: true },
      order: { fullName: 'ASC' },
    });
  }

  async listCompanyInterviews(userId: string, companyId: string) {
    await this.requireMembership(userId, companyId);
    const rows = await this.companyInterviewQuery(companyId).orderBy('interview.startsAt', 'ASC').getRawMany();
    return this.attachAssignmentsAndEvaluations(rows);
  }

  async schedule(userId: string, companyId: string, applicationId: string, dto: ScheduleInterviewDto) {
    await this.requireMembership(userId, companyId);
    const startsAt = this.parseFutureStart(dto.startsAt);
    this.validateMeetingDetails(dto.interviewType, dto.location, dto.meetingUrl);
    const interviewId = await this.dataSource.transaction(async (manager) => {
      const application = await manager.getRepository(Application).createQueryBuilder('application')
        .innerJoin(Job, 'job', 'job.id = application.jobId')
        .where('application.id = :applicationId AND job.companyId = :companyId', { applicationId, companyId })
        .setLock('pessimistic_write')
        .getOne();
      if (!application) throw new NotFoundException('Application not found for this company.');
      if (terminalApplicationStatuses.includes(application.status)) throw new ConflictException('Interviews cannot be scheduled for a closed application.');

      await this.lockAndValidateInterviewers(manager, dto.interviewerIds);
      await this.assertNoInterviewerConflict(manager, dto.interviewerIds, startsAt, dto.durationMinutes);

      const interview = await manager.getRepository(Interview).save(manager.getRepository(Interview).create({
        applicationId,
        scheduledByUserId: userId,
        startsAt,
        durationMinutes: dto.durationMinutes,
        interviewType: dto.interviewType,
        location: dto.location?.trim() || null,
        meetingUrl: dto.meetingUrl?.trim() || null,
        status: 'SCHEDULED',
      }));

      await manager.getRepository(InterviewAssignment).insert(dto.interviewerIds.map((interviewerUserId) => ({
        interviewId: interview.id,
        interviewerUserId,
        assignedByUserId: userId,
      })));

      if (application.status !== 'INTERVIEW_SCHEDULED') {
        const previousStatus = application.status;
        application.status = 'INTERVIEW_SCHEDULED';
        await manager.getRepository(Application).save(application);
        await manager.getRepository(ApplicationStageHistory).save({
          applicationId,
          changedByUserId: userId,
          previousStatus,
          newStatus: 'INTERVIEW_SCHEDULED',
          note: 'Interview scheduled.',
        });
      }
      return interview.id;
    });
    const rows = await this.companyInterviewQuery(companyId).andWhere('interview.id = :interviewId', { interviewId }).getRawMany();
    return (await this.attachAssignmentsAndEvaluations(rows))[0];
  }

  async update(userId: string, companyId: string, interviewId: string, dto: UpdateInterviewDto) {
    await this.requireMembership(userId, companyId);
    await this.dataSource.transaction(async (manager) => {
      const interview = await manager.getRepository(Interview).createQueryBuilder('interview')
        .innerJoin(Application, 'application', 'application.id = interview.applicationId')
        .innerJoin(Job, 'job', 'job.id = application.jobId')
        .where('interview.id = :interviewId AND job.companyId = :companyId', { interviewId, companyId })
        .setLock('pessimistic_write')
        .getOne();
      if (!interview) throw new NotFoundException('Interview not found for this company.');
      if (dto.status === 'COMPLETED' || dto.status === 'NO_SHOW') throw new ConflictException('The assigned interviewer records attendance and completion.');

      const isChangingSchedule = dto.startsAt !== undefined || dto.durationMinutes !== undefined || dto.interviewType !== undefined
        || dto.location !== undefined || dto.meetingUrl !== undefined || dto.interviewerIds !== undefined;
      const isChangingStatus = dto.status !== undefined && dto.status !== interview.status;
      if (terminalInterviewStatuses.includes(interview.status) && (isChangingSchedule || isChangingStatus)) {
        throw new ConflictException('A finished or cancelled interview cannot be changed or reopened.');
      }

      const startsAt = dto.startsAt ? this.parseFutureStart(dto.startsAt) : interview.startsAt;
      const durationMinutes = dto.durationMinutes ?? interview.durationMinutes;
      const interviewType = dto.interviewType ?? interview.interviewType;
      const location = dto.location !== undefined ? dto.location : interview.location;
      const meetingUrl = dto.meetingUrl !== undefined ? dto.meetingUrl : interview.meetingUrl;
      this.validateMeetingDetails(interviewType, location, meetingUrl);

      if (dto.interviewerIds) {
        await this.lockAndValidateInterviewers(manager, dto.interviewerIds);
        await this.assertNoInterviewerConflict(manager, dto.interviewerIds, startsAt, durationMinutes, interviewId);
        await manager.getRepository(InterviewAssignment).delete({ interviewId });
        await manager.getRepository(InterviewAssignment).insert(dto.interviewerIds.map((interviewerUserId) => ({
          interviewId,
          interviewerUserId,
          assignedByUserId: userId,
        })));
      } else if (dto.startsAt || dto.durationMinutes) {
        const assigned = await manager.getRepository(InterviewAssignment).find({ where: { interviewId } });
        await this.assertNoInterviewerConflict(manager, assigned.map((item) => item.interviewerUserId), startsAt, durationMinutes, interviewId);
      }

      interview.startsAt = startsAt;
      interview.durationMinutes = durationMinutes;
      interview.interviewType = interviewType;
      interview.location = typeof location === 'string' ? location.trim() || null : null;
      interview.meetingUrl = typeof meetingUrl === 'string' ? meetingUrl.trim() || null : null;
      if (dto.startsAt !== undefined && interview.status === 'SCHEDULED') {
        interview.candidateAvailability = 'PENDING';
        interview.candidateResponseReason = null;
        interview.candidateResponseMessage = null;
      }
      if (dto.status) interview.status = dto.status;
      if (dto.cancellationReason !== undefined) interview.cancellationReason = dto.cancellationReason?.trim() || null;
      await manager.getRepository(Interview).save(interview);
    });
    const rows = await this.companyInterviewQuery(companyId).andWhere('interview.id = :interviewId', { interviewId }).getRawMany();
    if (!rows.length) throw new NotFoundException('Interview not found for this company.');
    return (await this.attachAssignmentsAndEvaluations(rows))[0];
  }

  async listAssigned(userId: string) {
    const rows = await this.interviews.createQueryBuilder('interview')
      .innerJoin(InterviewAssignment, 'assignment', 'assignment.interviewId = interview.id')
      .innerJoin(Application, 'application', 'application.id = interview.applicationId')
      .innerJoin(Job, 'job', 'job.id = application.jobId')
      .innerJoin('candidate_profile', 'profile', 'profile.id = application.candidateProfileId')
      .innerJoin(User, 'candidate', 'candidate.id = profile.userId')
      .innerJoin('companies', 'company', 'company.id = job.companyId')
      .leftJoin(InterviewEvaluation, 'evaluation', 'evaluation.interviewId = interview.id AND evaluation.interviewerUserId = :userId', { userId })
      .where('assignment.interviewerUserId = :userId', { userId })
      .select([
        'interview.id AS id', 'interview.applicationId AS "applicationId"', 'interview.startsAt AS "startsAt"',
        'interview.durationMinutes AS "durationMinutes"', 'interview.interviewType AS "interviewType"',
        'interview.location AS location', 'interview.meetingUrl AS "meetingUrl"', 'interview.status AS status',
        'application.status AS "applicationStatus"', 'job.title AS "jobTitle"', 'company.name AS "companyName"',
        'candidate.fullName AS "candidateName"', 'candidate.email AS "candidateEmail"', 'profile.currentTitle AS "candidateTitle"',
        'profile.location AS "candidateLocation"', 'profile.phoneNumber AS "candidatePhone"', 'profile.professionalSummary AS "candidateSummary"',
        'interview.candidateAvailability AS "candidateAvailability"', 'interview.candidateResponseReason AS "candidateResponseReason"',
        'interview.candidateResponseMessage AS "candidateResponseMessage"', 'interview.attendanceOutcome AS "attendanceOutcome"',
        'interview.cancellationReason AS "cancellationReason"', 'evaluation.id AS "evaluationId"',
        'evaluation.overallScore AS "evaluationScore"', 'evaluation.feedback AS "evaluationFeedback"',
      ])
      .orderBy(`CASE WHEN interview.status = 'SCHEDULED' AND interview.startsAt >= CURRENT_TIMESTAMP THEN 0 ELSE 1 END`, 'ASC')
      .addOrderBy(`CASE WHEN interview.status = 'SCHEDULED' AND interview.startsAt >= CURRENT_TIMESTAMP THEN interview.startsAt END`, 'ASC')
      .addOrderBy('interview.startsAt', 'DESC')
      .getRawMany();
    return rows.map((row) => ({ ...row, startsAt: new Date(row.startsAt).toISOString(), evaluation: row.evaluationId ? { id: row.evaluationId, overallScore: row.evaluationScore, feedback: row.evaluationFeedback } : null }));
  }

  async submitEvaluation(userId: string, interviewId: string, dto: SubmitInterviewEvaluationDto) {
    const assignment = await this.assignments.findOneBy({ interviewId, interviewerUserId: userId });
    if (!assignment) throw new NotFoundException('Assigned interview not found.');
    const interview = await this.interviews.findOneBy({ id: interviewId });
    if (!interview) throw new NotFoundException('Assigned interview not found.');
    if (interview.status !== 'COMPLETED' || interview.attendanceOutcome !== 'ATTENDED') throw new ConflictException('Record that the candidate attended and the interview was completed before submitting an evaluation.');
    try {
      const evaluation = await this.evaluations.save(this.evaluations.create({
        interviewId,
        interviewerUserId: userId,
        overallScore: dto.overallScore,
        feedback: dto.feedback.trim(),
      }));
      return { id: evaluation.id, interviewId, overallScore: evaluation.overallScore, feedback: evaluation.feedback, submittedAt: evaluation.submittedAt };
    } catch (error) {
      const dbError = error as { code?: string; driverError?: { code?: string } };
      if ((dbError.driverError?.code ?? dbError.code) === '23505') throw new ConflictException('An evaluation has already been submitted for this interview.');
      throw error;
    }
  }

  async recordAttendance(userId: string, interviewId: string, outcome: 'ATTENDED' | 'NO_SHOW') {
    return this.dataSource.transaction(async (manager) => {
      const interview = await manager.getRepository(Interview).createQueryBuilder('interview')
        .where('interview.id = :interviewId', { interviewId })
        .setLock('pessimistic_write')
        .getOne();
      if (!interview) throw new NotFoundException('Assigned interview not found.');
      const assignment = await manager.getRepository(InterviewAssignment).findOneBy({ interviewId, interviewerUserId: userId });
      if (!assignment) throw new NotFoundException('Assigned interview not found.');
      if (interview.status !== 'SCHEDULED') throw new ConflictException('Attendance can only be recorded for a scheduled interview.');
      const interviewDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(interview.startsAt);
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
      if (interviewDay !== today) throw new ConflictException('Attendance can only be recorded on the scheduled interview date.');
      interview.attendanceOutcome = outcome;
      interview.attendanceRecordedByUserId = userId;
      interview.attendanceRecordedAt = new Date();
      if (outcome === 'ATTENDED') interview.status = 'COMPLETED';
      if (outcome === 'NO_SHOW') interview.status = 'NO_SHOW';
      await manager.getRepository(Interview).save(interview);
      return { id: interview.id, status: interview.status, attendanceOutcome: interview.attendanceOutcome, attendanceRecordedAt: interview.attendanceRecordedAt };
    });
  }

  async respondAsCandidate(userId: string, interviewId: string, dto: CandidateInterviewResponseDto) {
    const interview = await this.interviews.createQueryBuilder('interview')
      .innerJoin(Application, 'application', 'application.id = interview.applicationId')
      .innerJoin('candidate_profile', 'profile', 'profile.id = application.candidateProfileId')
      .where('interview.id = :interviewId AND profile.userId = :userId', { interviewId, userId })
      .getOne();
    if (!interview) throw new NotFoundException('Interview not found.');
    if (interview.status !== 'SCHEDULED' || interview.startsAt.getTime() <= Date.now()) throw new ConflictException('Availability can only be changed before a scheduled interview begins.');
    if (dto.availability === 'DECLINED' && !dto.reason?.trim()) throw new ConflictException('Add a short reason if you cannot attend.');
    interview.candidateAvailability = dto.availability;
    interview.candidateResponseReason = dto.availability === 'DECLINED' ? dto.reason!.trim() : null;
    interview.candidateResponseMessage = dto.message?.trim() || null;
    await this.interviews.save(interview);
    return { id: interview.id, candidateAvailability: interview.candidateAvailability, candidateResponseReason: interview.candidateResponseReason, candidateResponseMessage: interview.candidateResponseMessage };
  }

  private async requireMembership(userId: string, companyId: string) {
    const membership = await this.memberships.findOneBy({ userId, companyId });
    if (!membership) throw new NotFoundException('Company not found.');
    return membership;
  }

  private parseFutureStart(value: string) {
    const date = new Date(value);
    const offset = value.match(/([+-])(\d{2}):(\d{2})$/);
    const localDate = value.match(/^(\d{4}-\d{2}-\d{2})T/)?.[1];
    if (localDate && offset) {
      const offsetMinutes = (Number(offset[2]) * 60 + Number(offset[3])) * (offset[1] === '+' ? 1 : -1);
      const todayAtOffset = new Date(Date.now() + offsetMinutes * 60_000).toISOString().slice(0, 10);
      if (localDate <= todayAtOffset) throw new ConflictException('Choose an interview date starting tomorrow.');
    }
    if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
      throw new ConflictException('Choose an interview start time in the future.');
    }
    return date;
  }

  private validateMeetingDetails(type: InterviewType, location?: string | null, meetingUrl?: string | null) {
    if (type === 'VIDEO' && !meetingUrl?.trim()) throw new ConflictException('Add a secure HTTPS meeting link for a video interview.');
    if (type === 'ONSITE' && !location?.trim()) throw new ConflictException('Add the location for an on-site interview.');
  }

  private async lockAndValidateInterviewers(manager: EntityManager, interviewerIds: string[]) {
    await manager.query('SELECT id FROM users WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE', [interviewerIds]);
    const active = await manager.getRepository(User).find({
      where: { id: In(interviewerIds), role: USER_ROLES.INTERVIEWER, status: USER_STATUSES.ACTIVE },
      select: { id: true },
    });
    if (active.length !== new Set(interviewerIds).size) throw new NotFoundException('One or more active interviewers could not be found.');
  }

  private async assertNoInterviewerConflict(manager: EntityManager, interviewerIds: string[], startsAt: Date, durationMinutes: number, exceptInterviewId?: string) {
    if (!interviewerIds.length) return;
    const query = manager.getRepository(InterviewAssignment).createQueryBuilder('assignment')
      .innerJoin(Interview, 'interview', 'interview.id = assignment.interviewId')
      .where('assignment.interviewerUserId IN (:...interviewerIds)', { interviewerIds })
      .andWhere("interview.status = 'SCHEDULED'")
      .andWhere('interview.startsAt < :endsAt', { endsAt: new Date(startsAt.getTime() + durationMinutes * 60_000) })
      .andWhere("interview.startsAt + (interview.durationMinutes * INTERVAL '1 minute') > :startsAt", { startsAt });
    if (exceptInterviewId) query.andWhere('interview.id <> :exceptInterviewId', { exceptInterviewId });
    if (await query.getCount()) throw new ConflictException('An interviewer already has an interview during that time.');
  }

  private companyInterviewQuery(companyId: string) {
    return this.interviews.createQueryBuilder('interview')
      .innerJoin(Application, 'application', 'application.id = interview.applicationId')
      .innerJoin(Job, 'job', 'job.id = application.jobId')
      .innerJoin('companies', 'company', 'company.id = job.companyId')
      .innerJoin('candidate_profile', 'profile', 'profile.id = application.candidateProfileId')
      .innerJoin(User, 'candidate', 'candidate.id = profile.userId')
      .where('job.companyId = :companyId', { companyId })
      .select([
        'interview.id AS id', 'interview.applicationId AS "applicationId"', 'interview.startsAt AS "startsAt"',
        'interview.durationMinutes AS "durationMinutes"', 'interview.interviewType AS "interviewType"',
        'interview.location AS location', 'interview.meetingUrl AS "meetingUrl"', 'interview.status AS status',
        'interview.createdAt AS "createdAt"', 'job.title AS "jobTitle"', 'company.name AS "companyName"',
        'candidate.fullName AS "candidateName"',
        'interview.candidateAvailability AS "candidateAvailability"', 'interview.candidateResponseReason AS "candidateResponseReason"',
        'interview.candidateResponseMessage AS "candidateResponseMessage"', 'interview.attendanceOutcome AS "attendanceOutcome"',
        'interview.cancellationReason AS "cancellationReason"',
      ]);
  }

  private async attachAssignmentsAndEvaluations(rows: Array<Record<string, any>>) {
    if (!rows.length) return [];
    const ids = rows.map((row) => row.id);
    const assignments = await this.assignments.find({ where: { interviewId: In(ids) } });
    const evaluations = await this.evaluations.find({ where: { interviewId: In(ids) }, order: { submittedAt: 'ASC' } });
    const interviewerIds = [...new Set(assignments.map((item) => item.interviewerUserId))];
    const interviewers = interviewerIds.length ? await this.users.find({
      where: { id: In(interviewerIds) },
      select: { id: true, fullName: true },
    }) : [];
    const interviewerById = new Map(interviewers.map((user) => [user.id, user.fullName]));
    const assignmentsByInterview = new Map<string, InterviewAssignment[]>();
    for (const item of assignments) assignmentsByInterview.set(item.interviewId, [...(assignmentsByInterview.get(item.interviewId) ?? []), item]);
    const result = rows.map((row) => ({
      ...row,
      startsAt: new Date(row.startsAt).toISOString(),
      interviewers: (assignmentsByInterview.get(row.id) ?? []).map((item) => ({ id: item.interviewerUserId, fullName: interviewerById.get(item.interviewerUserId) ?? null })),
      evaluations: evaluations.filter((item) => item.interviewId === row.id).map((item) => ({
        id: item.id,
        interviewerId: item.interviewerUserId,
        interviewerName: interviewerById.get(item.interviewerUserId) ?? null,
        overallScore: item.overallScore,
        feedback: item.feedback,
        submittedAt: item.submittedAt,
      })),
    }));
    return result;
  }
}
