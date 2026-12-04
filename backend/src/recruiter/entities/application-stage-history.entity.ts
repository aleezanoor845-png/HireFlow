import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';
import type { ApplicationStatus } from './application.entity';

@Entity({ name: 'application_stage_history' })
export class ApplicationStageHistory {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'application_id', type: 'uuid' })
  applicationId!: string;

  @Column({ name: 'changed_by_user_id', type: 'uuid' })
  changedByUserId!: string;

  @Column({ name: 'previous_status', type: 'varchar', length: 24, nullable: true })
  previousStatus!: ApplicationStatus | null;

  @Column({ name: 'new_status', type: 'varchar', length: 24 })
  newStatus!: ApplicationStatus;

  @Column({ type: 'text', nullable: true })
  note!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;
}
