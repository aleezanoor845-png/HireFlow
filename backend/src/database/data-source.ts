import 'reflect-metadata';
import 'dotenv/config';
import { DataSource } from 'typeorm';
import { CandidateProfile } from '../candidate/entities/candidate-profile.entity';
import { CandidateSkill } from '../candidate/entities/candidate-skill.entity';
import { CandidateSchema1795973046000 } from './migrations/1795973046000-CandidateSchema';
import { CreateSharedUsers1795973047000 } from './migrations/1795973047000-CreateSharedUsers';
import { User } from '../users/entities/user.entity';
import { Company } from '../recruiter/entities/company.entity';
import { CompanyMembership } from '../recruiter/entities/company-membership.entity';
import { Skill } from '../recruiter/entities/skill.entity';
import { Job } from '../recruiter/entities/job.entity';
import { JobRequiredSkill } from '../recruiter/entities/job-required-skill.entity';
import { Application } from '../recruiter/entities/application.entity';
import { ApplicationStageHistory } from '../recruiter/entities/application-stage-history.entity';
import { RecruiterPlatform1795973048000 } from './migrations/1795973048000-RecruiterPlatform';
import { Interview } from '../interviews/entities/interview.entity';
import { InterviewAssignment } from '../interviews/entities/interview-assignment.entity';
import { InterviewEvaluation } from '../interviews/entities/interview-evaluation.entity';
import { InterviewEvaluation1795973049000 } from './migrations/1795973049000-InterviewEvaluation';
import { JobRequiredSkillImportance1795973050000 } from './migrations/1795973050000-JobRequiredSkillImportance';
import { InterviewWorkflowOutcomes1795973051000 } from './migrations/1795973051000-InterviewWorkflowOutcomes';
import { AccountApprovalAndOffers1795973052000 } from './migrations/1795973052000-AccountApprovalAndOffers';
import { OfferLetter } from '../offers/entities/offer-letter.entity';
import { IndustrySkillCatalog1795973053000 } from './migrations/1795973053000-IndustrySkillCatalog';
import { InterviewKit } from '../interviews/entities/interview-kit.entity';
import { InterviewQuestionTemplate } from '../interviews/entities/interview-question-template.entity';
import { Notification } from '../notifications/notification.entity';
import { InterviewOffersNotifications1795973054000 } from './migrations/1795973054000-InterviewOffersNotifications';

export default new DataSource({
  type: 'postgres',
  url: process.env.DATABASE_URL,
  entities: [CandidateProfile, CandidateSkill, User, Company, CompanyMembership, Skill, Job, JobRequiredSkill, Application, ApplicationStageHistory, Interview, InterviewAssignment, InterviewEvaluation, InterviewKit, InterviewQuestionTemplate, OfferLetter, Notification],
  migrations: [CandidateSchema1795973046000, CreateSharedUsers1795973047000, RecruiterPlatform1795973048000, InterviewEvaluation1795973049000, JobRequiredSkillImportance1795973050000, InterviewWorkflowOutcomes1795973051000, AccountApprovalAndOffers1795973052000, IndustrySkillCatalog1795973053000, InterviewOffersNotifications1795973054000],
  synchronize: false,
});
