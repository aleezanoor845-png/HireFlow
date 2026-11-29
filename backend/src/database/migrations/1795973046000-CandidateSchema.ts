import { MigrationInterface, QueryRunner } from 'typeorm';

export class CandidateSchema1795973046000 implements MigrationInterface {
  name = 'CandidateSchema1795973046000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE candidate_profile (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id uuid NOT NULL UNIQUE,
        current_title varchar(120),
        location varchar(160),
        phone_number varchar(40),
        professional_summary text,
        years_experience numeric(4,1),
        linkedin_url varchar(400),
        portfolio_url varchar(400),
        cv_storage_key varchar(180),
        cv_original_name varchar(255),
        cv_mime_type varchar(100),
        cv_size_bytes integer,
        cv_uploaded_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT candidate_profile_experience_nonnegative CHECK (years_experience IS NULL OR years_experience >= 0),
        CONSTRAINT candidate_profile_cv_metadata_complete CHECK (
          (cv_storage_key IS NULL AND cv_original_name IS NULL AND cv_mime_type IS NULL AND cv_size_bytes IS NULL AND cv_uploaded_at IS NULL)
          OR (cv_storage_key IS NOT NULL AND cv_original_name IS NOT NULL AND cv_mime_type IS NOT NULL AND cv_size_bytes IS NOT NULL AND cv_uploaded_at IS NOT NULL)
        )
      )
    `);
    await queryRunner.query(`
      CREATE TABLE candidate_skill (
        candidate_profile_id uuid NOT NULL REFERENCES candidate_profile(id) ON DELETE CASCADE,
        skill_id uuid NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (candidate_profile_id, skill_id)
      )
    `);
    await queryRunner.query('CREATE INDEX candidate_skill_skill_id_idx ON candidate_skill(skill_id)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE candidate_skill');
    await queryRunner.query('DROP TABLE candidate_profile');
  }
}
