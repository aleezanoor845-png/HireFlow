import { MigrationInterface, QueryRunner } from 'typeorm';

export class JobRequiredSkillImportance1795973050000 implements MigrationInterface {
  name = 'JobRequiredSkillImportance1795973050000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE job_required_skills ADD COLUMN weight smallint NOT NULL DEFAULT 1`);
    await queryRunner.query(`ALTER TABLE job_required_skills ADD CONSTRAINT job_required_skills_weight_check CHECK (weight BETWEEN 1 AND 3)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE job_required_skills DROP CONSTRAINT job_required_skills_weight_check');
    await queryRunner.query('ALTER TABLE job_required_skills DROP COLUMN weight');
  }
}
