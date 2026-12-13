import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CandidateModule } from './candidate/candidate.module';
import { AuthModule } from './auth/auth.module';
import { CandidateProfile } from './candidate/entities/candidate-profile.entity';
import { CandidateSkill } from './candidate/entities/candidate-skill.entity';
import { CandidateSchema1795973046000 } from './database/migrations/1795973046000-CandidateSchema';
import { CreateSharedUsers1795973047000 } from './database/migrations/1795973047000-CreateSharedUsers';
import { User } from './users/entities/user.entity';
import { UsersModule } from './users/users.module';
import { Company } from './recruiter/entities/company.entity';
import { CompanyMembership } from './recruiter/entities/company-membership.entity';
import { Skill } from './recruiter/entities/skill.entity';
import { Job } from './recruiter/entities/job.entity';
import { JobRequiredSkill } from './recruiter/entities/job-required-skill.entity';
import { Application } from './recruiter/entities/application.entity';
import { ApplicationStageHistory } from './recruiter/entities/application-stage-history.entity';
import { RecruiterPlatform1795973048000 } from './database/migrations/1795973048000-RecruiterPlatform';
import { RecruiterModule } from './recruiter/recruiter.module';
import { Interview } from './interviews/entities/interview.entity';
import { InterviewAssignment } from './interviews/entities/interview-assignment.entity';
import { InterviewEvaluation } from './interviews/entities/interview-evaluation.entity';
import { InterviewEvaluation1795973049000 } from './database/migrations/1795973049000-InterviewEvaluation';
import { JobRequiredSkillImportance1795973050000 } from './database/migrations/1795973050000-JobRequiredSkillImportance';
import { InterviewWorkflowOutcomes1795973051000 } from './database/migrations/1795973051000-InterviewWorkflowOutcomes';
import { InterviewsModule } from './interviews/interviews.module';
import { AccountApprovalAndOffers1795973052000 } from './database/migrations/1795973052000-AccountApprovalAndOffers';
import { OfferLetter } from './offers/entities/offer-letter.entity';
import { AdminModule } from './admin/admin.module';
import { OffersModule } from './offers/offers.module';
import { IndustrySkillCatalog1795973053000 } from './database/migrations/1795973053000-IndustrySkillCatalog';
import { InterviewKit } from './interviews/entities/interview-kit.entity';
import { InterviewQuestionTemplate } from './interviews/entities/interview-question-template.entity';
import { InterviewOffersNotifications1795973054000 } from './database/migrations/1795973054000-InterviewOffersNotifications';
import { Notification } from './notifications/notification.entity';
import { NotificationsModule } from './notifications/notifications.module';
import { AssistantModule } from './assistant/assistant.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const databaseUrl = config.get<string>('DATABASE_URL');
        if (!databaseUrl) throw new Error('DATABASE_URL must be configured before the backend can start.');
        return {
          type: 'postgres' as const,
          url: databaseUrl,
          entities: [CandidateProfile, CandidateSkill, User, Company, CompanyMembership, Skill, Job, JobRequiredSkill, Application, ApplicationStageHistory, Interview, InterviewAssignment, InterviewEvaluation, InterviewKit, InterviewQuestionTemplate, OfferLetter, Notification],
          migrations: [CandidateSchema1795973046000, CreateSharedUsers1795973047000, RecruiterPlatform1795973048000, InterviewEvaluation1795973049000, JobRequiredSkillImportance1795973050000, InterviewWorkflowOutcomes1795973051000, AccountApprovalAndOffers1795973052000, IndustrySkillCatalog1795973053000, InterviewOffersNotifications1795973054000],
          synchronize: false,
          migrationsRun: false,
        };
      },
    }),
    CandidateModule,
    UsersModule,
    AuthModule,
    RecruiterModule,
    InterviewsModule,
    AdminModule,
    OffersModule,
    NotificationsModule,
    AssistantModule,
  ],
})
export class AppModule {}
