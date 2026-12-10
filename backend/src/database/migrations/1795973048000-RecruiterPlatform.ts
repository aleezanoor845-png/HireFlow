import { MigrationInterface, QueryRunner } from 'typeorm';

export class RecruiterPlatform1795973048000 implements MigrationInterface {
  name = 'RecruiterPlatform1795973048000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE companies (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(160) NOT NULL,
        description text,
        website varchar(400),
        industry varchar(120),
        location varchar(160),
        created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT companies_name_not_empty CHECK (length(btrim(name)) > 0)
      )
    `);
    await queryRunner.query(`
      CREATE TABLE company_memberships (
        company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
        user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        membership_role varchar(24) NOT NULL DEFAULT 'RECRUITER',
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (company_id, user_id),
        CONSTRAINT company_membership_role_check CHECK (membership_role IN ('OWNER', 'RECRUITER', 'HIRING_MANAGER'))
      )
    `);
    await queryRunner.query("CREATE UNIQUE INDEX company_one_owner_idx ON company_memberships(company_id) WHERE membership_role = 'OWNER'");
    await queryRunner.query('CREATE INDEX company_memberships_user_idx ON company_memberships(user_id)');
    await queryRunner.query(`
      CREATE TABLE skills (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar(120) NOT NULL,
        normalized_name varchar(120) NOT NULL UNIQUE,
        category varchar(80),
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT skills_name_not_empty CHECK (length(btrim(name)) > 0)
      )
    `);
    await queryRunner.query(`
      INSERT INTO skills (id, name, normalized_name, category) VALUES
        ('a1000000-0000-4000-8000-000000000001', 'React', 'react', 'Frontend'),
        ('a1000000-0000-4000-8000-000000000002', 'TypeScript', 'typescript', 'Frontend'),
        ('a1000000-0000-4000-8000-000000000003', 'Accessibility', 'accessibility', 'Design'),
        ('a1000000-0000-4000-8000-000000000004', 'Figma', 'figma', 'Design'),
        ('a1000000-0000-4000-8000-000000000005', 'Node.js', 'node.js', 'Backend'),
        ('a1000000-0000-4000-8000-000000000006', 'PostgreSQL', 'postgresql', 'Database'),
        ('a1000000-0000-4000-8000-000000000007', 'CSS', 'css', 'Frontend'),
        ('a1000000-0000-4000-8000-000000000008', 'User research', 'user research', 'Design'),
        ('a1000000-0000-4000-8000-000000000009', 'REST APIs', 'rest apis', 'Backend'),
        ('a1000000-0000-4000-8000-000000000010', 'Git', 'git', 'Tools')
    `);
    await queryRunner.query(`
      CREATE TABLE jobs (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        company_id uuid NOT NULL REFERENCES companies(id) ON DELETE RESTRICT,
        created_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        title varchar(160) NOT NULL,
        description text NOT NULL,
        location varchar(160) NOT NULL,
        employment_type varchar(32) NOT NULL,
        work_mode varchar(20) NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'DRAFT',
        deadline timestamptz,
        posted_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT jobs_title_not_empty CHECK (length(btrim(title)) > 0),
        CONSTRAINT jobs_description_not_empty CHECK (length(btrim(description)) > 0),
        CONSTRAINT jobs_location_not_empty CHECK (length(btrim(location)) > 0),
        CONSTRAINT jobs_employment_type_check CHECK (employment_type IN ('FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP')),
        CONSTRAINT jobs_work_mode_check CHECK (work_mode IN ('REMOTE', 'HYBRID', 'ON_SITE')),
        CONSTRAINT jobs_status_check CHECK (status IN ('DRAFT', 'PUBLISHED', 'CLOSED')),
        CONSTRAINT jobs_publish_timestamp_check CHECK ((status = 'PUBLISHED' AND posted_at IS NOT NULL) OR status <> 'PUBLISHED')
      )
    `);
    await queryRunner.query('CREATE INDEX jobs_company_status_idx ON jobs(company_id, status)');
    await queryRunner.query('CREATE INDEX jobs_published_date_idx ON jobs(posted_at DESC) WHERE status = \'PUBLISHED\'');
    await queryRunner.query(`
      CREATE TABLE job_required_skills (
        job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
        skill_id uuid NOT NULL REFERENCES skills(id) ON DELETE RESTRICT,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (job_id, skill_id)
      )
    `);
    await queryRunner.query('CREATE INDEX job_required_skills_skill_idx ON job_required_skills(skill_id)');
    await queryRunner.query(`
      CREATE TABLE applications (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        candidate_profile_id uuid NOT NULL REFERENCES candidate_profile(id) ON DELETE RESTRICT,
        job_id uuid NOT NULL REFERENCES jobs(id) ON DELETE RESTRICT,
        status varchar(24) NOT NULL DEFAULT 'APPLIED',
        submitted_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT applications_candidate_job_unique UNIQUE (candidate_profile_id, job_id),
        CONSTRAINT applications_status_check CHECK (status IN ('APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN'))
      )
    `);
    await queryRunner.query('CREATE INDEX applications_job_status_idx ON applications(job_id, status)');
    await queryRunner.query('CREATE INDEX applications_candidate_submitted_idx ON applications(candidate_profile_id, submitted_at DESC)');
    await queryRunner.query(`
      CREATE TABLE application_stage_history (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        application_id uuid NOT NULL REFERENCES applications(id) ON DELETE RESTRICT,
        changed_by_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
        previous_status varchar(24),
        new_status varchar(24) NOT NULL,
        note text,
        created_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT application_history_status_check CHECK (
          (previous_status IS NULL OR previous_status IN ('APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN'))
          AND new_status IN ('APPLIED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'OFFERED', 'HIRED', 'REJECTED', 'WITHDRAWN')
        )
      )
    `);
    await queryRunner.query('CREATE INDEX application_stage_history_application_idx ON application_stage_history(application_id, created_at)');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    const [result] = await queryRunner.query(`
      SELECT
        EXISTS (SELECT 1 FROM companies) AS has_companies,
        EXISTS (SELECT 1 FROM candidate_skill) AS has_candidate_skill_references,
        EXISTS (SELECT 1 FROM skills WHERE id NOT IN (
          'a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002',
          'a1000000-0000-4000-8000-000000000003', 'a1000000-0000-4000-8000-000000000004',
          'a1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000006',
          'a1000000-0000-4000-8000-000000000007', 'a1000000-0000-4000-8000-000000000008',
          'a1000000-0000-4000-8000-000000000009', 'a1000000-0000-4000-8000-000000000010'
        )) AS has_added_skills
    `);
    if (result?.has_companies || result?.has_candidate_skill_references || result?.has_added_skills) {
      throw new Error('Refusing to remove recruiter data or skills used by Candidate profiles. Use a reviewed forward migration.');
    }
    await queryRunner.query('DROP TABLE application_stage_history');
    await queryRunner.query('DROP TABLE applications');
    await queryRunner.query('DROP TABLE job_required_skills');
    await queryRunner.query('DROP TABLE jobs');
    await queryRunner.query('DROP TABLE skills');
    await queryRunner.query('DROP TABLE company_memberships');
    await queryRunner.query('DROP TABLE companies');
  }
}
