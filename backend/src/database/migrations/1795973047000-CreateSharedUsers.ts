import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateSharedUsers1795973047000 implements MigrationInterface {
  name = 'CreateSharedUsers1795973047000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE users (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        email varchar(254),
        full_name varchar(120),
        password_hash varchar(255),
        role varchar(20) NOT NULL,
        status varchar(20) NOT NULL DEFAULT 'PENDING',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT users_email_unique UNIQUE (email),
        CONSTRAINT users_email_lowercase CHECK (email IS NULL OR email = lower(email)),
        CONSTRAINT users_role_check CHECK (role IN ('CANDIDATE', 'RECRUITER', 'INTERVIEWER', 'ADMIN')),
        CONSTRAINT users_status_check CHECK (status IN ('PENDING', 'ACTIVE', 'SUSPENDED')),
        CONSTRAINT users_active_identity_complete CHECK (
          status <> 'ACTIVE' OR (email IS NOT NULL AND full_name IS NOT NULL AND password_hash IS NOT NULL)
        )
      )
    `);

    // These values come only from the existing Candidate identity column. Do not
    // infer names, emails, passwords, or replacement IDs for legacy profiles.
    await queryRunner.query(`
      INSERT INTO users (id, role, status)
      SELECT user_id, 'CANDIDATE', 'PENDING'
      FROM candidate_profile
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const result = await queryRunner.query('SELECT EXISTS (SELECT 1 FROM users) AS has_users');
    if (result[0]?.has_users) {
      throw new Error('Refusing to drop users while account or legacy identity data exists. Use a reviewed forward migration.');
    }
    await queryRunner.query('DROP TABLE users');
  }
}
