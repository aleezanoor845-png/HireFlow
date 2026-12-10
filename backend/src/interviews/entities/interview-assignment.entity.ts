import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity({ name: 'interview_assignments' })
export class InterviewAssignment {
  @PrimaryColumn({ name: 'interview_id', type: 'uuid' })
  interviewId!: string;

  @PrimaryColumn({ name: 'interviewer_user_id', type: 'uuid' })
  interviewerUserId!: string;

  @Column({ name: 'assigned_by_user_id', type: 'uuid' })
  assignedByUserId!: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
