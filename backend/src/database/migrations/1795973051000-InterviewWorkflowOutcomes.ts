import { MigrationInterface, QueryRunner } from 'typeorm';

export class InterviewWorkflowOutcomes1795973051000 implements MigrationInterface {
  name = 'InterviewWorkflowOutcomes1795973051000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE interviews
      ADD COLUMN candidate_availability varchar(16) NOT NULL DEFAULT 'PENDING',
      ADD COLUMN candidate_response_reason varchar(1000),
      ADD COLUMN candidate_response_message varchar(1000),
      ADD COLUMN attendance_outcome varchar(16) NOT NULL DEFAULT 'PENDING',
      ADD COLUMN attendance_recorded_by_user_id uuid REFERENCES users(id) ON DELETE RESTRICT,
      ADD COLUMN attendance_recorded_at timestamptz,
      ADD COLUMN cancellation_reason varchar(1000),
      ADD CONSTRAINT interviews_candidate_availability_check CHECK (candidate_availability IN ('PENDING', 'ATTENDING', 'DECLINED')),
      ADD CONSTRAINT interviews_attendance_outcome_check CHECK (attendance_outcome IN ('PENDING', 'ATTENDED', 'NO_SHOW')),
      ADD CONSTRAINT interviews_attendance_consistency_check CHECK ((attendance_outcome = 'PENDING' AND attendance_recorded_by_user_id IS NULL AND attendance_recorded_at IS NULL) OR (attendance_outcome <> 'PENDING' AND attendance_recorded_by_user_id IS NOT NULL AND attendance_recorded_at IS NOT NULL))`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const startedTransaction = !queryRunner.isTransactionActive;
    if (startedTransaction) await queryRunner.startTransaction();
    try {
      await queryRunner.query('LOCK TABLE interviews IN ACCESS EXCLUSIVE MODE');
      const [result] = await queryRunner.query('SELECT EXISTS (SELECT 1 FROM interviews WHERE candidate_availability <> \'PENDING\' OR candidate_response_reason IS NOT NULL OR candidate_response_message IS NOT NULL OR attendance_outcome <> \'PENDING\' OR cancellation_reason IS NOT NULL) AS has_workflow_data');
      if (result?.has_workflow_data) throw new Error('Refusing to remove interview workflow data. Use a reviewed forward migration.');
      await queryRunner.query(`ALTER TABLE interviews
        DROP CONSTRAINT interviews_candidate_availability_check,
        DROP CONSTRAINT interviews_attendance_outcome_check,
        DROP CONSTRAINT interviews_attendance_consistency_check,
        DROP COLUMN candidate_availability,
        DROP COLUMN candidate_response_reason,
        DROP COLUMN candidate_response_message,
        DROP COLUMN attendance_outcome,
        DROP COLUMN attendance_recorded_by_user_id,
        DROP COLUMN attendance_recorded_at,
        DROP COLUMN cancellation_reason`);
      if (startedTransaction) await queryRunner.commitTransaction();
    } catch (error) {
      if (startedTransaction && queryRunner.isTransactionActive) await queryRunner.rollbackTransaction();
      throw error;
    }
  }
}
