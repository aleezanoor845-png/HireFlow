import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity({ name: 'offer_letters' })
export class OfferLetter {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ name: 'application_id', type: 'uuid', unique: true })
  applicationId!: string;

  @Column({ name: 'created_by_user_id', type: 'uuid' })
  createdByUserId!: string;

  @Column({ name: 'candidate_name', type: 'varchar', length: 120 })
  candidateName!: string;

  @Column({ name: 'company_name', type: 'varchar', length: 160 })
  companyName!: string;

  @Column({ name: 'job_title', type: 'varchar', length: 160 })
  jobTitle!: string;

  @Column({ name: 'offer_date', type: 'date', default: () => 'CURRENT_DATE' })
  offerDate!: string;

  @Column({ name: 'letter_text', type: 'text' })
  letterText!: string;

  @CreateDateColumn({ name: 'generated_at', type: 'timestamptz' })
  generatedAt!: Date;

  @Column({ name: 'candidate_viewed_at', type: 'timestamptz', nullable: true })
  candidateViewedAt!: Date | null;

  @Column({ type: 'varchar', length: 16, default: 'PENDING' }) status!: 'PENDING' | 'ACCEPTED' | 'REJECTED' | 'EXPIRED' | 'WITHDRAWN';
  @Column({ name: 'compensation_details', type: 'varchar', length: 500, nullable: true }) compensationDetails!: string | null;
  @Column({ name: 'employment_type', type: 'varchar', length: 40, nullable: true }) employmentType!: string | null;
  @Column({ name: 'proposed_start_date', type: 'date', nullable: true }) proposedStartDate!: string | null;
  @Column({ name: 'expires_at', type: 'date', nullable: true }) expiresAt!: string | null;
  @Column({ name: 'additional_details', type: 'text', nullable: true }) additionalDetails!: string | null;
  @Column({ name: 'responded_at', type: 'timestamptz', nullable: true }) respondedAt!: Date | null;
}
