import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'interview_question_templates' })
export class InterviewQuestionTemplate {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'company_id', type: 'uuid' }) companyId!: string;
  @Column({ name: 'created_by_user_id', type: 'uuid' }) createdByUserId!: string;
  @Column({ name: 'question_text', type: 'varchar', length: 1000 }) questionText!: string;
  @Column({ type: 'varchar', length: 60, nullable: true }) category!: string | null;
  @Column({ name: 'evaluation_guidance', type: 'varchar', length: 1000, nullable: true }) evaluationGuidance!: string | null;
  @Column({ type: 'boolean', default: true }) active!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
}
