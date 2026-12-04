import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, Unique } from 'typeorm';

@Entity({ name: 'interview_evaluations' })
@Unique('interview_evaluations_interviewer_unique', ['interviewId', 'interviewerUserId'])
export class InterviewEvaluation {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'interview_id', type: 'uuid' })
  interviewId!: string;

  @Column({ name: 'interviewer_user_id', type: 'uuid' })
  interviewerUserId!: string;

  @Column({ name: 'overall_score', type: 'smallint' })
  overallScore!: number;

  @Column({ type: 'text' })
  feedback!: string;

  @CreateDateColumn({ name: 'submitted_at', type: 'timestamptz' })
  submittedAt!: Date;
}
