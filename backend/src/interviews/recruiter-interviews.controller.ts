import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { USER_ROLES } from '../common/roles';
import { ScheduleInterviewDto } from './dto/schedule-interview.dto';
import { UpdateInterviewDto } from './dto/update-interview.dto';
import { InterviewsService } from './interviews.service';
import { SaveInterviewKitDto } from './dto/save-interview-kit.dto';
import { UpdateQuestionTemplateDto } from './dto/update-question-template.dto';

@Controller('recruiter')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(USER_ROLES.RECRUITER)
export class RecruiterInterviewsController {
  constructor(private readonly interviews: InterviewsService) {}

  @Get('interviewers')
  interviewers() {
    return this.interviews.listInterviewers();
  }

  @Get('companies/:companyId/interviews')
  companyInterviews(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string) {
    return this.interviews.listCompanyInterviews(user.id, companyId);
  }

  @Get('companies/:companyId/interview-kits')
  kits(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string) { return this.interviews.listInterviewKits(user.id, companyId); }

  @Get('companies/:companyId/interview-question-templates')
  questionTemplates(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string) { return this.interviews.listQuestionTemplates(user.id, companyId); }

  @Patch('companies/:companyId/interview-question-templates/:templateId')
  updateQuestionTemplate(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string, @Param('templateId', ParseUUIDPipe) templateId: string, @Body() dto: UpdateQuestionTemplateDto) { return this.interviews.updateQuestionTemplate(user.id, companyId, templateId, dto); }

  @Post('companies/:companyId/interview-kits')
  saveKit(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string, @Body() dto: SaveInterviewKitDto) { return this.interviews.saveInterviewKit(user.id, companyId, dto); }

  @Patch('companies/:companyId/interview-kits/:kitId')
  updateKit(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string, @Param('kitId', ParseUUIDPipe) kitId: string, @Body() dto: SaveInterviewKitDto) { return this.interviews.saveInterviewKit(user.id, companyId, dto, kitId); }

  @Post('companies/:companyId/applications/:applicationId/interviews')
  schedule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('applicationId', ParseUUIDPipe) applicationId: string,
    @Body() dto: ScheduleInterviewDto,
  ) {
    return this.interviews.schedule(user.id, companyId, applicationId, dto);
  }

  @Patch('companies/:companyId/interviews/:interviewId')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('companyId', ParseUUIDPipe) companyId: string,
    @Param('interviewId', ParseUUIDPipe) interviewId: string,
    @Body() dto: UpdateInterviewDto,
  ) {
    return this.interviews.update(user.id, companyId, interviewId, dto);
  }
}
