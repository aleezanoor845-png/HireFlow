import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { Application } from '../recruiter/entities/application.entity';
import { ApplicationStageHistory } from '../recruiter/entities/application-stage-history.entity';
import { CompanyMembership } from '../recruiter/entities/company-membership.entity';
import { Job } from '../recruiter/entities/job.entity';
import { User } from '../users/entities/user.entity';
import { InterviewAssignment } from './entities/interview-assignment.entity';
import { InterviewEvaluation } from './entities/interview-evaluation.entity';
import { Interview } from './entities/interview.entity';
import { InterviewerController } from './interviewer.controller';
import { InterviewsService } from './interviews.service';
import { RecruiterInterviewsController } from './recruiter-interviews.controller';
import { CandidateInterviewsController } from './candidate-interviews.controller';
import { InterviewKit } from './entities/interview-kit.entity';
import { InterviewQuestionTemplate } from './entities/interview-question-template.entity';

@Module({
  imports: [
    AuthModule,
    TypeOrmModule.forFeature([
      Interview,
      InterviewAssignment,
      InterviewEvaluation,
      InterviewKit,
      InterviewQuestionTemplate,
      User,
      Application,
      ApplicationStageHistory,
      CompanyMembership,
      Job,
    ]),
  ],
  controllers: [RecruiterInterviewsController, InterviewerController, CandidateInterviewsController],
  providers: [InterviewsService],
  exports: [InterviewsService],
})
export class InterviewsModule {}
