import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { AssistantModule } from '../assistant/assistant.module';
import { CandidateModule } from '../candidate/candidate.module';
import { User } from '../users/entities/user.entity';
import { CandidateProfile } from '../candidate/entities/candidate-profile.entity';
import { CandidateSkill } from '../candidate/entities/candidate-skill.entity';
import { Application } from './entities/application.entity';
import { ApplicationStageHistory } from './entities/application-stage-history.entity';
import { Company } from './entities/company.entity';
import { CompanyMembership } from './entities/company-membership.entity';
import { Job } from './entities/job.entity';
import { JobRequiredSkill } from './entities/job-required-skill.entity';
import { Skill } from './entities/skill.entity';
import { RecruiterController } from './recruiter.controller';
import { RecruiterService } from './recruiter.service';

@Module({
  imports: [
    AuthModule,
    AssistantModule,
    CandidateModule,
    TypeOrmModule.forFeature([User, CandidateProfile, CandidateSkill, Company, CompanyMembership, Skill, Job, JobRequiredSkill, Application, ApplicationStageHistory]),
  ],
  controllers: [RecruiterController],
  providers: [RecruiterService],
})
export class RecruiterModule {}
