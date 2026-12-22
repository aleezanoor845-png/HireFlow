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
import { InterviewKit } from './entities/interview-kit.entity';
import { SaveInterviewKitDto } from './dto/save-interview-kit.dto';
import { InterviewQuestionTemplate } from './entities/interview-question-template.entity';
import { UpdateQuestionTemplateDto } from './dto/update-question-template.dto';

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
    @InjectRepository(InterviewKit) private readonly kits: Repository<InterviewKit>,
    @InjectRepository(InterviewQuestionTemplate) private readonly questionTemplates: Repository<InterviewQuestionTemplate>,
  ) {}

  async listInterviewKits(userId: string, companyId: string) {
    await this.requireMembership(userId, companyId);
    return this.kits.find({ where: { companyId }, order: { active: 'DESC', name: 'ASC' } });
  }

  async listQuestionTemplates(userId: string, companyId: string) {
    await this.requireMembership(userId, companyId);
    return this.questionTemplates.find({ where: { companyId }, order: { active: 'DESC', category: 'ASC', questionText: 'ASC' } });
  }

  async updateQuestionTemplate(userId: string, companyId: string, templateId: string, dto: UpdateQuestionTemplateDto) {
    await this.requireMembership(userId, companyId);
    const template = await this.questionTemplates.findOneBy({ id: templateId, companyId });
    if (!template) throw new NotFoundException('Question template not found.');
    if (dto.questionText !== undefined) template.questionText = dto.questionText.trim();
    if (dto.category !== undefined) template.category = dto.category?.trim() || null;
    if (dto.evaluationGuidance !== undefined) template.evaluationGuidance = dto.evaluationGuidance?.trim() || null;
    if (dto.active !== undefined) template.active = dto.active;
    return this.questionTemplates.save(template);
  }

  async saveInterviewKit(userId: string, companyId: string, dto: SaveInterviewKitDto, kitId?: string) {
    await this.requireMembership(userId, companyId);
    if (kitId) {
      const kit = await this.kits.findOneBy({ id: kitId, companyId });
      if (!kit) throw new NotFoundException('Interview kit not found.');
      kit.name = dto.name.trim(); kit.roundLabel = dto.roundLabel.trim();
      kit.questions = dto.questions; kit.criteria = dto.criteria; kit.active = dto.active ?? kit.active;
      const saved = await this.kits.save(kit); await this.saveQuestionTemplates(userId, companyId, dto.questions); return saved;
    }
    const saved = await this.kits.save(this.kits.create({ companyId, createdByUserId: userId, name: dto.name.trim(), roundLabel: dto.roundLabel.trim(), questions: dto.questions, criteria: dto.criteria, active: dto.active ?? true }));
    await this.saveQuestionTemplates(userId, companyId, dto.questions); return saved;
  }

  private async saveQuestionTemplates(userId: string, companyId: string, questions: SaveInterviewKitDto['questions']) {
    for (const question of questions) await this.questionTemplates.createQueryBuilder().insert().values({ companyId, createdByUserId: userId, questionText: question.text.trim(), category: question.category ?? null, evaluationGuidance: question.guidance ?? null, active: true }).orIgnore().execute();
  }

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

      let interviewKitSnapshot: Interview['interviewKitSnapshot'] = null;
      if (dto.interviewKitId) {
        const kit = await manager.getRepository(InterviewKit).findOneBy({ id: dto.interviewKitId, companyId, active: true });
        if (!kit) throw new NotFoundException('Active interview kit not found for this company.');
        interviewKitSnapshot = { name: kit.name, roundLabel: kit.roundLabel, questions: kit.questions, criteria: kit.criteria };
      }

      const interview = await manager.getRepository(Interview).save(manager.getRepository(Interview).create({
        applicationId,
        scheduledByUserId: userId,
        startsAt,
        durationMinutes: dto.durationMinutes,
        interviewType: dto.interviewType,
        location: dto.location?.trim() || null,
        meetingUrl: dto.meetingUrl?.trim() || null,
        interviewKitSnapshot,
        status: 'SCHEDULED',
      }));

      await manager.getRepository(InterviewAssignment).insert(dto.interviewerIds.map((interviewerUserId) => ({
        interviewId: interview.id,
        interviewerUserId,
        assignedByUserId: userId,
      })));
      await this.notifyInterviewParticipants(manager, interview.id, 'INTERVIEW_ASSIGNED', 'Interview scheduled', 'A new interview has been scheduled.', 'INTERVIEW');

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
      if (isChangingSchedule || dto.status === 'CANCELLED') await this.notifyInterviewParticipants(manager, interviewId, dto.status === 'CANCELLED' ? 'INTERVIEW_CANCELLED' : 'INTERVIEW_RESCHEDULED', dto.status === 'CANCELLED' ? 'Interview cancelled' : 'Interview updated', dto.status === 'CANCELLED' ? 'An interview has been cancelled.' : 'An interview schedule or assignment has changed.', 'INTERVIEW');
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
        'interview.interviewKitSnapshot AS "interviewKitSnapshot"',
        'application.status AS "applicationStatus"', 'job.title AS "jobTitle"', 'company.name AS "companyName"',
        'candidate.fullName AS "candidateName"', 'candidate.email AS "candidateEmail"', 'profile.currentTitle AS "candidateTitle"',
        'profile.location AS "candidateLocation"', 'profile.phoneNumber AS "candidatePhone"', 'profile.professionalSummary AS "candidateSummary"',
        'interview.candidateAvailability AS "candidateAvailability"', 'interview.candidateResponseReason AS "candidateResponseReason"',
        'interview.candidateResponseMessage AS "candidateResponseMessage"', 'interview.attendanceOutcome AS "attendanceOutcome"',
        'interview.cancellationReason AS "cancellationReason"', 'evaluation.id AS "evaluationId"',
        'evaluation.overallScore AS "evaluationScore"', 'evaluation.feedback AS "evaluationFeedback"',
        'evaluation.criterionRatings AS "criterionRatings"', 'evaluation.strengths AS "strengths"', 'evaluation.concerns AS "concerns"', 'evaluation.recommendation AS "recommendation"',
      ])
      .orderBy(`CASE WHEN interview.status = 'SCHEDULED' AND interview.startsAt >= CURRENT_TIMESTAMP THEN 0 ELSE 1 END`, 'ASC')
      .addOrderBy(`CASE WHEN interview.status = 'SCHEDULED' AND interview.startsAt >= CURRENT_TIMESTAMP THEN interview.startsAt END`, 'ASC')
      .addOrderBy('interview.startsAt', 'DESC')
      .getRawMany();
    return rows.map((row) => ({ ...row, startsAt: new Date(row.startsAt).toISOString(), evaluation: row.evaluationId ? { id: row.evaluationId, overallScore: row.evaluationScore, feedback: row.evaluationFeedback, criterionRatings: row.criterionRatings, strengths: row.strengths, concerns: row.concerns, recommendation: row.recommendation } : null }));
  }

  async submitEvaluation(userId: string, interviewId: string, dto: SubmitInterviewEvaluationDto) {
    const assignment = await this.assignments.findOneBy({ interviewId, interviewerUserId: userId });
    if (!assignment) throw new NotFoundException('Assigned interview not found.');
    const interview = await this.interviews.findOneBy({ id: interviewId });
    if (!interview) throw new NotFoundException('Assigned interview not found.');
    if (interview.status !== 'COMPLETED' || interview.attendanceOutcome !== 'ATTENDED') throw new ConflictException('Record that the candidate attended and the interview was completed before submitting an evaluation.');
    if (interview.interviewKitSnapshot) {
      const ratings = dto.criterionRatings ?? [];
      const rated = new Set(ratings.map((item) => item.criterion));
      if (rated.size !== ratings.length || ratings.some((item) => !interview.interviewKitSnapshot!.criteria.some((criterion) => criterion.name === item.criterion))) throw new ConflictException('Use each scorecard criterion once and do not add unlisted criteria.');
      const missing = interview.interviewKitSnapshot.criteria.filter((item) => item.required && !rated.has(item.name));
      if (missing.length) throw new ConflictException(`Rate each required criterion: ${missing.map((item) => item.name).join(', ')}.`);
    }
    try {
      const evaluation = await this.dataSource.transaction(async (manager) => {
        const saved = await manager.getRepository(InterviewEvaluation).save(manager.getRepository(InterviewEvaluation).create({
          interviewId, interviewerUserId: userId, overallScore: dto.overallScore, feedback: dto.feedback.trim(),
          criterionRatings: dto.criterionRatings ?? [], strengths: dto.strengths?.trim() ?? '', concerns: dto.concerns?.trim() ?? '', recommendation: dto.recommendation ?? 'HOLD',
        }));
        await manager.query(`INSERT INTO notifications (recipient_user_id, category, notification_type, title, description, reference_type, reference_id, dedupe_key)
          SELECT DISTINCT membership.user_id, 'EVALUATION', 'EVALUATION_SUBMITTED', 'Interview evaluation submitted', 'An interviewer submitted feedback for an interview.', 'INTERVIEW', $1::uuid, 'evaluation-submitted:' || ($1::uuid)::text || ':' || membership.user_id::text
          FROM interviews i JOIN applications a ON a.id = i.application_id JOIN jobs j ON j.id = a.job_id JOIN company_memberships membership ON membership.company_id = j.company_id
          JOIN users u ON u.id = membership.user_id AND u.role = 'RECRUITER' AND u.status = 'ACTIVE' WHERE i.id = $1 ON CONFLICT DO NOTHING`, [interviewId]);
        return saved;
      });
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
      if (interview.startsAt.getTime() > Date.now()) throw new ConflictException('Attendance can only be recorded after the scheduled interview start time.');
      interview.attendanceOutcome = outcome;
      interview.attendanceRecordedByUserId = userId;
      interview.attendanceRecordedAt = new Date();
      if (outcome === 'ATTENDED') interview.status = 'COMPLETED';
      if (outcome === 'NO_SHOW') interview.status = 'NO_SHOW';
      await manager.getRepository(Interview).save(interview);
      await this.notifyInterviewParticipants(manager, interviewId, outcome === 'ATTENDED' ? 'INTERVIEW_COMPLETED' : 'INTERVIEW_NO_SHOW', 'Interview attendance updated', outcome === 'ATTENDED' ? 'Attendance was recorded for an interview.' : 'The interview was marked as a no-show.', 'INTERVIEW');
      return { id: interview.id, status: interview.status, attendanceOutcome: interview.attendanceOutcome, attendanceRecordedAt: interview.attendanceRecordedAt };
    });
  }

  async respondAsCandidate(userId: string, interviewId: string, dto: CandidateInterviewResponseDto) {
    return this.dataSource.transaction(async (manager) => {
      const repository = manager.getRepository(Interview);
      const interview = await repository.createQueryBuilder('interview')
        .innerJoin(Application, 'application', 'application.id = interview.applicationId')
        .innerJoin('candidate_profile', 'profile', 'profile.id = application.candidateProfileId')
        .where('interview.id = :interviewId AND profile.userId = :userId', { interviewId, userId })
        .setLock('pessimistic_write', undefined, ['interview'])
        .getOne();
      if (!interview) throw new NotFoundException('Interview not found.');
      if (interview.status !== 'SCHEDULED' || interview.startsAt.getTime() <= Date.now()) throw new ConflictException('Availability can only be changed before a scheduled interview begins.');
      if (dto.availability === 'DECLINED' && !dto.reason?.trim()) throw new ConflictException('Add a short reason if you cannot attend.');
      const nextReason = dto.availability === 'DECLINED' ? dto.reason!.trim() : null;
      const nextMessage = dto.message?.trim() || null;
      const responseChanged = interview.candidateAvailability !== dto.availability
        || interview.candidateResponseReason !== nextReason
        || interview.candidateResponseMessage !== nextMessage;
      if (responseChanged) {
        interview.candidateAvailability = dto.availability;
        interview.candidateResponseReason = nextReason;
        interview.candidateResponseMessage = nextMessage;
        const savedInterview = await repository.save(interview);
        const recruiterRows = await manager.query(`SELECT DISTINCT membership.user_id AS "userId" FROM applications a JOIN jobs j ON j.id = a.job_id JOIN company_memberships membership ON membership.company_id = j.company_id JOIN users u ON u.id = membership.user_id AND u.role = 'RECRUITER' AND u.status = 'ACTIVE' WHERE a.id = $1`, [interview.applicationId]);
        const stateVersion = savedInterview.updatedAt?.toISOString?.() ?? new Date().toISOString();
        for (const row of recruiterRows) await manager.query(`INSERT INTO notifications (recipient_user_id, category, notification_type, title, description, reference_type, reference_id, dedupe_key)
          VALUES ($1, 'INTERVIEW', $2, 'Candidate responded to an interview', $3, 'INTERVIEW', $4, $5) ON CONFLICT DO NOTHING`, [row.userId, dto.availability === 'DECLINED' ? 'INTERVIEW_DECLINED' : 'INTERVIEW_CONFIRMED', `A candidate has ${dto.availability === 'DECLINED' ? 'declined' : 'confirmed'} an interview invitation.`, interviewId, `candidate-response:${interviewId}:${row.userId}:${stateVersion}`]);
      }
      return { id: interview.id, candidateAvailability: interview.candidateAvailability, candidateResponseReason: interview.candidateResponseReason, candidateResponseMessage: interview.candidateResponseMessage };
    });
  }

  private async requireMembership(userId: string, companyId: string) {
    const membership = await this.memberships.findOneBy({ userId, companyId });
    if (!membership) throw new NotFoundException('Company not found.');
    return membership;
  }

  private parseFutureStart(value: string) {
    const date = new Date(value);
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

  private async notifyInterviewParticipants(manager: EntityManager, interviewId: string, type: string, title: string, description: string, referenceType: string) {
    const recipients = await manager.query(`SELECT DISTINCT recipient_id AS "recipientId", starts_at AS "startsAt" FROM (
      SELECT assignment.interviewer_user_id AS recipient_id, interview.starts_at FROM interview_assignments assignment JOIN interviews interview ON interview.id = assignment.interview_id WHERE assignment.interview_id = $1
      UNION SELECT profile.user_id, interview.starts_at FROM interviews interview JOIN applications application ON application.id = interview.application_id JOIN candidate_profile profile ON profile.id = application.candidate_profile_id WHERE interview.id = $1
    ) recipients`, [interviewId]);
    for (const row of recipients) await manager.query(`INSERT INTO notifications (recipient_user_id, category, notification_type, title, description, reference_type, reference_id, dedupe_key)
      VALUES ($1, 'INTERVIEW', $2, $3, $4, $5, $6, $7) ON CONFLICT DO NOTHING`, [row.recipientId, type, title, description, referenceType, interviewId, `${type}:${interviewId}:${row.recipientId}:${new Date(row.startsAt).toISOString()}`]);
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
        'interview.interviewKitSnapshot AS "interviewKitSnapshot"',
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
        criterionRatings: item.criterionRatings,
        strengths: item.strengths,
        concerns: item.concerns,
        recommendation: item.recommendation,
        submittedAt: item.submittedAt,
      })),
    }));
    return result;
  }
}
