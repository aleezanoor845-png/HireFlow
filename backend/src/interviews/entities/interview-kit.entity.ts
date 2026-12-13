import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

export interface InterviewKitQuestion { text: string; category?: string; guidance?: string }
export interface InterviewKitCriterion { name: string; required: boolean }

@Entity({ name: 'interview_kits' })
export class InterviewKit {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ name: 'company_id', type: 'uuid' }) companyId!: string;
  @Column({ name: 'created_by_user_id', type: 'uuid' }) createdByUserId!: string;
  @Column({ type: 'varchar', length: 120 }) name!: string;
  @Column({ name: 'round_label', type: 'varchar', length: 80 }) roundLabel!: string;
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" }) questions!: InterviewKitQuestion[];
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" }) criteria!: InterviewKitCriterion[];
  @Column({ type: 'boolean', default: true }) active!: boolean;
  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' }) createdAt!: Date;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
}
