import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

@Entity({ name: 'candidate_profile' })
export class CandidateProfile {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  // The shared User relation is added when the agreed User entity is integrated.
  @Column({ name: 'user_id', type: 'uuid', unique: true })
  userId!: string;

  @Column({ name: 'current_title', type: 'varchar', length: 120, nullable: true })
  currentTitle!: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  location!: string | null;

  @Column({ name: 'phone_number', type: 'varchar', length: 40, nullable: true })
  phoneNumber!: string | null;

  @Column({ name: 'professional_summary', type: 'text', nullable: true })
  professionalSummary!: string | null;

  @Column({ name: 'years_experience', type: 'numeric', precision: 4, scale: 1, nullable: true })
  yearsExperience!: number | null;

  @Column({ name: 'linkedin_url', type: 'varchar', length: 400, nullable: true })
  linkedinUrl!: string | null;

  @Column({ name: 'portfolio_url', type: 'varchar', length: 400, nullable: true })
  portfolioUrl!: string | null;

  @Column({ name: 'cv_storage_key', type: 'varchar', length: 180, nullable: true, select: false })
  cvStorageKey!: string | null;

  @Column({ name: 'cv_original_name', type: 'varchar', length: 255, nullable: true })
  cvOriginalName!: string | null;

  @Column({ name: 'cv_mime_type', type: 'varchar', length: 100, nullable: true })
  cvMimeType!: string | null;

  @Column({ name: 'cv_size_bytes', type: 'integer', nullable: true })
  cvSizeBytes!: number | null;

  @Column({ name: 'cv_uploaded_at', type: 'timestamptz', nullable: true })
  cvUploadedAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
