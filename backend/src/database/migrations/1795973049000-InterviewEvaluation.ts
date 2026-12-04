import { MigrationInterface, QueryRunner } from 'typeorm';

export class InterviewEvaluation1795973049000 implements MigrationInterface {
  name = 'InterviewEvaluation1795973049000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE interviews (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL REFERENCES applications(id) ON DELETE RESTRICT,
        scheduled_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        starts_at timestamptz NOT NULL,
        duration_minutes smallint NOT NULL,
        interview_type varchar(16) NOT NULL,
        location varchar(240),
        meeting_url varchar(500),
        status varchar(16) NOT NULL DEFAULT 'SCHEDULED',
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT interviews_duration_check CHECK (duration_minutes BETWEEN 15 AND 240),
        CONSTRAINT interviews_type_check CHECK (interview_type IN ('VIDEO', 'PHONE', 'ONSITE')),
        CONSTRAINT interviews_status_check CHECK (status IN ('SCHEDULED', 'CANCELLED', 'COMPLETED', 'NO_SHOW')),
        CONSTRAINT interviews_video_link_check CHECK (interview_type <> 'VIDEO' OR meeting_url IS NOT NULL),
        CONSTRAINT interviews_onsite_location_check CHECK (interview_type <> 'ONSITE' OR location IS NOT NULL)
      )
    `);
    await queryRunner.query('CREATE INDEX interviews_application_start_idx ON interviews(application_id, starts_at)');
    await queryRunner.query('CREATE INDEX interviews_status_start_idx ON interviews(status, starts_at)');
    await queryRunner.query(`
      CREATE TABLE interview_assignments (
        interview_id uuid NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
        interviewer_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        assigned_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (interview_id, interviewer_user_id)
      )
    `);
    await queryRunner.query('CREATE INDEX interview_assignments_interviewer_idx ON interview_assignments(interviewer_user_id, interview_id)');
    await queryRunner.query(`
      CREATE TABLE interview_evaluations (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        interview_id uuid NOT NULL,
        interviewer_user_id uuid NOT NULL,
        overall_score smallint NOT NULL,
        feedback text NOT NULL,
        submitted_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT interview_evaluation_assignment_fk FOREIGN KEY (interview_id, interviewer_user_id)
          REFERENCES interview_assignments(interview_id, interviewer_user_id) ON DELETE RESTRICT,
        CONSTRAINT interview_evaluation_score_check CHECK (overall_score BETWEEN 1 AND 5),
        CONSTRAINT interview_evaluation_feedback_check CHECK (length(btrim(feedback)) BETWEEN 1 AND 5000),
        CONSTRAINT interview_evaluations_interviewer_unique UNIQUE (interview_id, interviewer_user_id)
      )
    `);
    await queryRunner.query('CREATE INDEX interview_evaluations_interview_idx ON interview_evaluations(interview_id, submitted_at)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [result] = await queryRunner.query(`
      SELECT EXISTS (SELECT 1 FROM interviews) AS has_interviews,
        EXISTS (SELECT 1 FROM interview_assignments) AS has_assignments,
        EXISTS (SELECT 1 FROM interview_evaluations) AS has_evaluations
    `);
    if (result?.has_interviews || result?.has_assignments || result?.has_evaluations) {
      throw new Error('Refusing to remove interview data. Use a reviewed forward migration.');
    }
    await queryRunner.query('DROP TABLE interview_evaluations');
    await queryRunner.query('DROP TABLE interview_assignments');
    await queryRunner.query('DROP TABLE interviews');
  }
}
