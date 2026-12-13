import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { CandidateController } from './candidate.controller';
import { CandidateService } from './candidate.service';
import { CandidateProfile } from './entities/candidate-profile.entity';
import { CandidateSkill } from './entities/candidate-skill.entity';
import { CandidateIdentityGuard } from './guards/candidate-identity.guard';
import { CandidateDemoPlatform } from './platform/candidate-demo.platform';
import { CANDIDATE_PLATFORM, SKILL_CATALOG } from './platform/candidate-platform.port';
import { CandidateProfileService } from './services/candidate-profile.service';
import { CandidateSkillService } from './services/candidate-skill.service';
import { CandidateCvService } from './services/candidate-cv.service';
import { CandidateDemoSkillCatalog } from './platform/candidate-demo-skills';
import { CandidateDatabasePlatform, CandidateDatabaseSkillCatalog } from './platform/candidate-database.platform';
import { ConfigService } from '@nestjs/config';
import { Company } from '../recruiter/entities/company.entity';
import { Skill } from '../recruiter/entities/skill.entity';
import { Job } from '../recruiter/entities/job.entity';
import { JobRequiredSkill } from '../recruiter/entities/job-required-skill.entity';
import { Application } from '../recruiter/entities/application.entity';
import { ApplicationStageHistory } from '../recruiter/entities/application-stage-history.entity';
import { Interview } from '../interviews/entities/interview.entity';
import { candidateDemoAdaptersEnabled } from './platform/candidate-demo-config';

@Module({
  imports: [TypeOrmModule.forFeature([CandidateProfile, CandidateSkill, Company, Skill, Job, JobRequiredSkill, Application, ApplicationStageHistory, Interview]), AuthModule],
  controllers: [CandidateController],
  providers: [
    CandidateService,
    CandidateProfileService,
    CandidateSkillService,
    CandidateCvService,
    CandidateIdentityGuard,
    CandidateDemoPlatform,
    CandidateDemoSkillCatalog,
    CandidateDatabasePlatform,
    CandidateDatabaseSkillCatalog,
    {
      provide: CANDIDATE_PLATFORM,
      inject: [ConfigService, CandidateDemoPlatform, CandidateDatabasePlatform],
      useFactory: (config: ConfigService, demo: CandidateDemoPlatform, database: CandidateDatabasePlatform) =>
        candidateDemoAdaptersEnabled(config) ? demo : database,
    },
    {
      provide: SKILL_CATALOG,
      inject: [ConfigService, CandidateDemoSkillCatalog, CandidateDatabaseSkillCatalog],
      useFactory: (config: ConfigService, demo: CandidateDemoSkillCatalog, database: CandidateDatabaseSkillCatalog) =>
        candidateDemoAdaptersEnabled(config) ? demo : database,
    },
  ],
  exports: [CandidateService, CandidateCvService],
})
export class CandidateModule {}
