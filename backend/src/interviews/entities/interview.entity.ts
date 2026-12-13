import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export const INTERVIEW_TYPES = ['VIDEO', 'PHONE', 'ONSITE'] as const;
export type InterviewType = (typeof INTERVIEW_TYPES)[number];

export const INTERVIEW_STATUSES = ['SCHEDULED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'] as const;
export type InterviewStatus = (typeof INTERVIEW_STATUSES)[number];
export const CANDIDATE_AVAILABILITY = ['PENDING', 'ATTENDING', 'DECLINED'] as const;
export type CandidateAvailability = (typeof CANDIDATE_AVAILABILITY)[number];
export const INTERVIEW_ATTENDANCE = ['PENDING', 'ATTENDED', 'NO_SHOW'] as const;
export type InterviewAttendance = (typeof INTERVIEW_ATTENDANCE)[number];

@Entity({ name: 'interviews' })
export class Interview {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId!: string;

  @Column({ name: 'scheduled_by_user_id', type: 'uuid' })
  scheduledByUserId!: string;

  @Column({ name: 'starts_at', type: 'timestamptz' })
  startsAt!: Date;

  @Column({ name: 'duration_minutes', type: 'smallint' })
  durationMinutes!: number;

  @Column({ name: 'interview_type', type: 'varchar', length: 16 })
  interviewType!: InterviewType;

  @Column({ type: 'varchar', length: 240, nullable: true })
  location!: string | null;

  @Column({ name: 'meeting_url', type: 'varchar', length: 500, nullable: true })
  meetingUrl!: string | null;

  @Column({ name: 'interview_kit_snapshot', type: 'jsonb', nullable: true })
  interviewKitSnapshot!: { name: string; roundLabel: string; questions: Array<{ text: string; category?: string; guidance?: string }>; criteria: Array<{ name: string; required: boolean }> } | null;

  @Column({ type: 'varchar', length: 16, default: 'SCHEDULED' })
  status!: InterviewStatus;

  @Column({ name: 'candidate_availability', type: 'varchar', length: 16, default: 'PENDING' })
  candidateAvailability!: CandidateAvailability;

  @Column({ name: 'candidate_response_reason', type: 'varchar', length: 1000, nullable: true })
  candidateResponseReason!: string | null;

  @Column({ name: 'candidate_response_message', type: 'varchar', length: 1000, nullable: true })
  candidateResponseMessage!: string | null;

  @Column({ name: 'attendance_outcome', type: 'varchar', length: 16, default: 'PENDING' })
  attendanceOutcome!: InterviewAttendance;

  @Column({ name: 'attendance_recorded_by_user_id', type: 'uuid', nullable: true })
  attendanceRecordedByUserId!: string | null;

  @Column({ name: 'attendance_recorded_at', type: 'timestamptz', nullable: true })
  attendanceRecordedAt!: Date | null;

  @Column({ name: 'cancellation_reason', type: 'varchar', length: 1000, nullable: true })
  cancellationReason!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
