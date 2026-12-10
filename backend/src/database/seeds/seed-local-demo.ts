import dataSource from '../data-source';
import { Company } from '../../recruiter/entities/company.entity';
import { CompanyMembership } from '../../recruiter/entities/company-membership.entity';
import { Job } from '../../recruiter/entities/job.entity';
import { JobRequiredSkill } from '../../recruiter/entities/job-required-skill.entity';
import { Skill } from '../../recruiter/entities/skill.entity';
import { User } from '../../users/entities/user.entity';

const demoRecruiter = {
  id: 'd0000000-0000-4000-8000-000000000001',
  email: 'local-demo-recruiter@hireflow.invalid',
  fullName: 'HireFlow Local Demo Recruiter',
};

const demoCompany = {
  id: 'd0000000-0000-4000-8000-000000000002',
  name: 'Harborlight Digital (Local Demo)',
  description: 'A fictional product studio for demonstrating HireFlow locally.',
  website: 'https://harborlight.example',
  industry: 'Software',
  location: 'Islamabad, Pakistan',
};

const demoJobs = [
  {
    id: 'd0000000-0000-4000-8000-000000000011',
    title: 'Frontend Engineer',
    description: 'Local demonstration vacancy. Build accessible product interfaces with React and TypeScript, collaborate with design, and contribute to a shared component system.',
    location: 'Islamabad, Pakistan',
    employmentType: 'FULL_TIME' as const,
    workMode: 'HYBRID' as const,
    skills: ['React', 'TypeScript', 'CSS', 'Accessibility'],
  },
  {
    id: 'd0000000-0000-4000-8000-000000000012',
    title: 'Product Designer',
    description: 'Local demonstration vacancy. Research user needs, prototype clear workflows, and partner with engineers to deliver polished product experiences.',
    location: 'Lahore, Pakistan',
    employmentType: 'FULL_TIME' as const,
    workMode: 'HYBRID' as const,
    skills: ['Figma', 'User research', 'Accessibility'],
  },
  {
    id: 'd0000000-0000-4000-8000-000000000013',
    title: 'Backend Engineer',
    description: 'Local demonstration vacancy. Develop reliable APIs and data services, write maintainable TypeScript, and work with PostgreSQL in a collaborative team.',
    location: 'Remote, Pakistan',
    employmentType: 'CONTRACT' as const,
    workMode: 'REMOTE' as const,
    skills: ['Node.js', 'PostgreSQL', 'REST APIs', 'Git'],
  },
];

async function seed() {
  await dataSource.initialize();
  try {
    await dataSource.transaction(async (manager) => {
      const [{ database_name: databaseName }] = await manager.query('SELECT current_database() AS database_name');
      if (databaseName !== 'hireflow') throw new Error('Local demo seed only runs against the hireflow database.');

      const users = manager.getRepository(User);
      const existingDemoUser = await users.createQueryBuilder('user')
        .addSelect('user.passwordHash')
        .where('user.id = :id OR user.email = :email', { id: demoRecruiter.id, email: demoRecruiter.email })
        .getOne();
      if (existingDemoUser) {
        if (existingDemoUser.id !== demoRecruiter.id || existingDemoUser.email !== demoRecruiter.email
          || existingDemoUser.fullName !== demoRecruiter.fullName || existingDemoUser.role !== 'RECRUITER'
          || existingDemoUser.status !== 'PENDING' || existingDemoUser.passwordHash !== null) {
          throw new Error('A demo Recruiter identity conflicts with existing data; no seed changes were committed.');
        }
      } else {
        await users.insert(users.create({
          ...demoRecruiter,
          role: 'RECRUITER',
          status: 'PENDING',
          passwordHash: null,
        }));
      }

      const companies = manager.getRepository(Company);
      const existingCompany = await companies.findOneBy({ id: demoCompany.id });
      if (existingCompany) {
        if (existingCompany.name !== demoCompany.name || existingCompany.createdByUserId !== demoRecruiter.id) {
          throw new Error('A local demo company ID conflicts with existing data; no seed changes were committed.');
        }
      } else {
        await companies.insert(companies.create({ ...demoCompany, createdByUserId: demoRecruiter.id }));
      }

      const memberships = manager.getRepository(CompanyMembership);
      const existingMembership = await memberships.findOneBy({ companyId: demoCompany.id, userId: demoRecruiter.id });
      if (existingMembership && existingMembership.membershipRole !== 'OWNER') {
        throw new Error('The local demo company membership has an unexpected role; no seed changes were committed.');
      }
      if (!existingMembership) await memberships.insert(memberships.create({ companyId: demoCompany.id, userId: demoRecruiter.id, membershipRole: 'OWNER' }));

      const skills = manager.getRepository(Skill);
      const skillNames = [...new Set(demoJobs.flatMap((job) => job.skills))];
      const skillRows = await skills.find({ where: skillNames.map((name) => ({ name })) });
      const skillByName = new Map(skillRows.map((skill) => [skill.name, skill]));
      const missingSkills = skillNames.filter((name) => !skillByName.has(name));
      if (missingSkills.length) throw new Error(`The shared skill catalog is missing required demo skills: ${missingSkills.join(', ')}.`);

      const jobs = manager.getRepository(Job);
      const jobSkills = manager.getRepository(JobRequiredSkill);
      for (const jobData of demoJobs) {
        const existingJob = await jobs.findOneBy({ id: jobData.id });
        if (existingJob) {
          if (existingJob.companyId !== demoCompany.id || existingJob.title !== jobData.title || existingJob.status !== 'PUBLISHED') {
            throw new Error(`Local demo job ID ${jobData.id} conflicts with existing data; no seed changes were committed.`);
          }
        } else {
          await jobs.insert(jobs.create({
            id: jobData.id,
            companyId: demoCompany.id,
            createdByUserId: demoRecruiter.id,
            title: jobData.title,
            description: jobData.description,
            location: jobData.location,
            employmentType: jobData.employmentType,
            workMode: jobData.workMode,
            status: 'PUBLISHED',
            deadline: null,
            postedAt: new Date(),
          }));
        }
        const links = jobData.skills.map((name) => ({ jobId: jobData.id, skillId: skillByName.get(name)!.id }));
        await jobSkills.createQueryBuilder().insert().values(links).orIgnore().execute();
      }
    });
    console.log('Local demo seed completed: 1 passwordless pending Recruiter identity, 1 company, 3 published jobs, and existing-catalog skill links. No Candidate applications or interviews were created.');
  } finally {
    await dataSource.destroy();
  }
}

void seed().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Local demo seed failed.');
  process.exitCode = 1;
});
