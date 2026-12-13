import { MigrationInterface, QueryRunner } from 'typeorm';

const skills: Array<[string, string, string, string]> = [
  ['b2000000-0000-4000-8000-000000000001', 'Communication', 'communication', 'Professional skills'],
  ['b2000000-0000-4000-8000-000000000002', 'Leadership', 'leadership', 'Professional skills'],
  ['b2000000-0000-4000-8000-000000000003', 'Teamwork', 'teamwork', 'Professional skills'],
  ['b2000000-0000-4000-8000-000000000004', 'Problem Solving', 'problem solving', 'Professional skills'],
  ['b2000000-0000-4000-8000-000000000005', 'Time Management', 'time management', 'Professional skills'],
  ['b2000000-0000-4000-8000-000000000006', 'Customer Service', 'customer service', 'Professional skills'],
  ['b2000000-0000-4000-8000-000000000007', 'Project Management', 'project management', 'Professional skills'],
  ['b2000000-0000-4000-8000-000000000008', 'JavaScript', 'javascript', 'Programming'],
  ['b2000000-0000-4000-8000-000000000009', 'Python', 'python', 'Programming'],
  ['b2000000-0000-4000-8000-000000000010', 'Java', 'java', 'Programming'],
  ['b2000000-0000-4000-8000-000000000011', 'C++', 'c++', 'Programming'],
  ['b2000000-0000-4000-8000-000000000012', 'HTML', 'html', 'Web development'],
  ['b2000000-0000-4000-8000-000000000013', 'MySQL', 'mysql', 'Database'],
  ['b2000000-0000-4000-8000-000000000014', 'Microsoft Excel', 'microsoft excel', 'Office and productivity'],
  ['b2000000-0000-4000-8000-000000000015', 'Food Safety', 'food safety', 'Hospitality'],
  ['b2000000-0000-4000-8000-000000000016', 'Kitchen Operations', 'kitchen operations', 'Hospitality'],
  ['b2000000-0000-4000-8000-000000000017', 'Patient Care', 'patient care', 'Healthcare'],
  ['b2000000-0000-4000-8000-000000000018', 'Medical Documentation', 'medical documentation', 'Healthcare'],
  ['b2000000-0000-4000-8000-000000000019', 'Accounting', 'accounting', 'Finance'],
  ['b2000000-0000-4000-8000-000000000020', 'Financial Analysis', 'financial analysis', 'Finance'],
  ['b2000000-0000-4000-8000-000000000021', 'Sales', 'sales', 'Retail'],
  ['b2000000-0000-4000-8000-000000000022', 'Inventory Management', 'inventory management', 'Retail and operations'],
];

const ids = skills.map(([id]) => id);

export class IndustrySkillCatalog1795973053000 implements MigrationInterface {
  name = 'IndustrySkillCatalog1795973053000';

  async up(queryRunner: QueryRunner): Promise<void> {
    for (const [id, name, normalizedName, category] of skills) {
      await queryRunner.query(`INSERT INTO skills (id, name, normalized_name, category)
        VALUES ($1, $2, $3, $4) ON CONFLICT (normalized_name) DO NOTHING`, [id, name, normalizedName, category]);
    }
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const startedTransaction = !queryRunner.isTransactionActive;
    if (startedTransaction) await queryRunner.startTransaction();
    try {
      // Blocks concurrent skill links and catalog writes until the check and delete finish.
      await queryRunner.query('LOCK TABLE candidate_skill, job_required_skills, skills IN SHARE ROW EXCLUSIVE MODE');
      const [usage] = await queryRunner.query(`SELECT
        EXISTS (SELECT 1 FROM candidate_skill WHERE skill_id = ANY($1::uuid[])) AS used_by_candidates,
        EXISTS (SELECT 1 FROM job_required_skills WHERE skill_id = ANY($1::uuid[])) AS used_by_jobs`, [ids]);
      if (usage?.used_by_candidates || usage?.used_by_jobs) {
        throw new Error('Refusing to remove industry skills used by Candidate profiles or job requirements. Use a reviewed forward migration.');
      }
      await queryRunner.query('DELETE FROM skills WHERE id = ANY($1::uuid[])', [ids]);
      if (startedTransaction) await queryRunner.commitTransaction();
    } catch (error) {
      if (startedTransaction && queryRunner.isTransactionActive) await queryRunner.rollbackTransaction();
      throw error;
    }
  }
}
