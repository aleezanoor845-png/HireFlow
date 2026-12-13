import { MigrationInterface, QueryRunner } from 'typeorm';

export class InterviewOffersNotifications1795973054000 implements MigrationInterface {
  name = 'InterviewOffersNotifications1795973054000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TABLE interview_kits (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT, name varchar(120) NOT NULL,
      round_label varchar(80) NOT NULL, questions jsonb NOT NULL DEFAULT '[]'::jsonb,
      criteria jsonb NOT NULL DEFAULT '[]'::jsonb, active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT interview_kits_content_check CHECK (jsonb_typeof(questions) = 'array' AND jsonb_typeof(criteria) = 'array')
    )`);
    await queryRunner.query(`CREATE TABLE interview_question_templates (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT, question_text varchar(1000) NOT NULL,
      category varchar(60), evaluation_guidance varchar(1000), active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT interview_question_text_nonempty CHECK (length(btrim(question_text)) >= 5)
    )`);
    await queryRunner.query('CREATE UNIQUE INDEX interview_question_templates_company_text_idx ON interview_question_templates(company_id, lower(btrim(question_text)))');
    await queryRunner.query('CREATE INDEX interview_question_templates_company_active_idx ON interview_question_templates(company_id, active)');
    await queryRunner.query('CREATE INDEX interview_kits_company_active_idx ON interview_kits(company_id, active, name)');
    await queryRunner.query(`ALTER TABLE interviews ADD COLUMN interview_kit_snapshot jsonb`);
    await queryRunner.query(`ALTER TABLE interview_evaluations
      ADD COLUMN criterion_ratings jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN strengths text NOT NULL DEFAULT '', ADD COLUMN concerns text NOT NULL DEFAULT '',
      ADD COLUMN recommendation varchar(20) NOT NULL DEFAULT 'HOLD',
      ADD CONSTRAINT interview_evaluation_recommendation_check CHECK (recommendation IN ('STRONG_HIRE','HIRE','HOLD','NO_HIRE')),
      ADD CONSTRAINT interview_evaluation_ratings_array_check CHECK (jsonb_typeof(criterion_ratings) = 'array')`);

    await queryRunner.query(`ALTER TABLE offer_letters
      ADD COLUMN status varchar(16) NOT NULL DEFAULT 'PENDING',
      ADD COLUMN compensation_details varchar(500), ADD COLUMN employment_type varchar(40),
      ADD COLUMN proposed_start_date date, ADD COLUMN expires_at date, ADD COLUMN additional_details text,
      ADD COLUMN responded_at timestamptz,
      ADD CONSTRAINT offer_letters_status_check CHECK (status IN ('PENDING','ACCEPTED','REJECTED','EXPIRED','WITHDRAWN')),
      ADD CONSTRAINT offer_letters_expiry_check CHECK (expires_at IS NULL OR expires_at >= offer_date)`);
    await queryRunner.query('CREATE INDEX offer_letters_status_expiry_idx ON offer_letters(status, expires_at)');
    await queryRunner.query(`CREATE TABLE offer_status_history (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), offer_id uuid NOT NULL REFERENCES offer_letters(id) ON DELETE CASCADE,
      changed_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      previous_status varchar(16), new_status varchar(16) NOT NULL, note varchar(500),
      created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT offer_status_history_new_status_check CHECK (new_status IN ('PENDING','ACCEPTED','REJECTED','EXPIRED','WITHDRAWN'))
    )`);
    await queryRunner.query('CREATE INDEX offer_status_history_offer_idx ON offer_status_history(offer_id, created_at)');
    await queryRunner.query(`INSERT INTO offer_status_history (offer_id, changed_by_user_id, previous_status, new_status, created_at)
      SELECT id, created_by_user_id, NULL, status, generated_at FROM offer_letters`);

    await queryRunner.query(`CREATE TABLE notifications (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), recipient_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category varchar(24) NOT NULL, notification_type varchar(48) NOT NULL, title varchar(160) NOT NULL,
      description varchar(500) NOT NULL, reference_type varchar(24), reference_id uuid,
      dedupe_key varchar(180), read_at timestamptz, created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT notifications_category_check CHECK (category IN ('APPLICATION','INTERVIEW','EVALUATION','OFFER','SYSTEM'))
    )`);
    await queryRunner.query('CREATE UNIQUE INDEX notifications_dedupe_idx ON notifications(recipient_user_id, dedupe_key) WHERE dedupe_key IS NOT NULL');
    await queryRunner.query('CREATE INDEX notifications_recipient_created_idx ON notifications(recipient_user_id, created_at DESC)');
    await queryRunner.query('CREATE INDEX notifications_unread_idx ON notifications(recipient_user_id, created_at DESC) WHERE read_at IS NULL');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE notifications');
    await queryRunner.query('DROP TABLE offer_status_history');
    await queryRunner.query('DROP INDEX offer_letters_status_expiry_idx');
    await queryRunner.query(`ALTER TABLE offer_letters DROP CONSTRAINT offer_letters_expiry_check, DROP CONSTRAINT offer_letters_status_check,
      DROP COLUMN responded_at, DROP COLUMN additional_details, DROP COLUMN expires_at, DROP COLUMN proposed_start_date,
      DROP COLUMN employment_type, DROP COLUMN compensation_details, DROP COLUMN status`);
    await queryRunner.query(`ALTER TABLE interview_evaluations DROP CONSTRAINT interview_evaluation_ratings_array_check,
      DROP CONSTRAINT interview_evaluation_recommendation_check, DROP COLUMN recommendation, DROP COLUMN concerns,
      DROP COLUMN strengths, DROP COLUMN criterion_ratings`);
    await queryRunner.query('ALTER TABLE interviews DROP COLUMN interview_kit_snapshot');
    await queryRunner.query('DROP INDEX interview_kits_company_active_idx');
    await queryRunner.query('DROP TABLE interview_kits');
    await queryRunner.query('DROP INDEX interview_question_templates_company_active_idx');
    await queryRunner.query('DROP INDEX interview_question_templates_company_text_idx');
    await queryRunner.query('DROP TABLE interview_question_templates');
  }
}
