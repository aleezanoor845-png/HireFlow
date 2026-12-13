import { MigrationInterface, QueryRunner } from 'typeorm';

export class AccountApprovalAndOffers1795973052000 implements MigrationInterface {
  name = 'AccountApprovalAndOffers1795973052000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE users
      DROP CONSTRAINT users_status_check,
      ADD COLUMN requested_company_name varchar(160),
      ADD COLUMN reviewed_by_user_id uuid REFERENCES users(id) ON DELETE RESTRICT,
      ADD COLUMN reviewed_at timestamptz,
      ADD COLUMN review_note varchar(1000),
      ADD CONSTRAINT users_status_check CHECK (status IN ('PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED')),
      ADD CONSTRAINT users_review_metadata_complete CHECK (
        (reviewed_by_user_id IS NULL AND reviewed_at IS NULL)
        OR (reviewed_by_user_id IS NOT NULL AND reviewed_at IS NOT NULL)
      ),
      ADD CONSTRAINT users_requested_company_name_check CHECK (
        requested_company_name IS NULL OR length(btrim(requested_company_name)) BETWEEN 2 AND 160
      )`);
    await queryRunner.query(`CREATE TABLE offer_letters (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      application_id uuid NOT NULL UNIQUE REFERENCES applications(id) ON DELETE RESTRICT,
      created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      candidate_name varchar(120) NOT NULL,
      company_name varchar(160) NOT NULL,
      job_title varchar(160) NOT NULL,
      offer_date date NOT NULL DEFAULT CURRENT_DATE,
      letter_text text NOT NULL,
      generated_at timestamptz NOT NULL DEFAULT now(),
      candidate_viewed_at timestamptz,
      CONSTRAINT offer_letters_content_check CHECK (length(btrim(letter_text)) BETWEEN 1 AND 10000)
    )`);
    await queryRunner.query('CREATE INDEX offer_letters_viewed_idx ON offer_letters(candidate_viewed_at)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const startedTransaction = !queryRunner.isTransactionActive;
    if (startedTransaction) await queryRunner.startTransaction();
    try {
      await queryRunner.query('LOCK TABLE users, offer_letters IN ACCESS EXCLUSIVE MODE');
      const [result] = await queryRunner.query(`SELECT
        EXISTS (SELECT 1 FROM offer_letters) AS has_offers,
        EXISTS (SELECT 1 FROM users WHERE status = 'REJECTED' OR requested_company_name IS NOT NULL OR reviewed_by_user_id IS NOT NULL OR reviewed_at IS NOT NULL OR review_note IS NOT NULL) AS has_review_data`);
      if (result?.has_offers || result?.has_review_data) {
        throw new Error('Refusing to remove account review or offer data. Use a reviewed forward migration.');
      }
      await queryRunner.query('DROP INDEX offer_letters_viewed_idx');
      await queryRunner.query('DROP TABLE offer_letters');
      await queryRunner.query(`ALTER TABLE users
        DROP CONSTRAINT users_review_metadata_complete,
        DROP CONSTRAINT users_requested_company_name_check,
        DROP CONSTRAINT users_status_check,
        DROP COLUMN requested_company_name,
        DROP COLUMN reviewed_by_user_id,
        DROP COLUMN reviewed_at,
        DROP COLUMN review_note,
        ADD CONSTRAINT users_status_check CHECK (status IN ('PENDING', 'ACTIVE', 'SUSPENDED'))`);
      if (startedTransaction) await queryRunner.commitTransaction();
    } catch (error) {
      if (startedTransaction && queryRunner.isTransactionActive) await queryRunner.rollbackTransaction();
      throw error;
    }
  }
}
