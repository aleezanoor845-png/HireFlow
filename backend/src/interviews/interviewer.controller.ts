import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { USER_ROLES } from '../common/roles';
import { SubmitInterviewEvaluationDto } from './dto/submit-interview-evaluation.dto';
import { InterviewsService } from './interviews.service';
import { RecordInterviewAttendanceDto } from './dto/record-interview-attendance.dto';

@Controller('interviewer')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(USER_ROLES.INTERVIEWER)
export class InterviewerController {
  constructor(private readonly interviews: InterviewsService) {}

  @Get('me/interviews')
  assignedInterviews(@CurrentUser() user: AuthenticatedUser) {
    return this.interviews.listAssigned(user.id);
  }

  @Post('interviews/:interviewId/evaluation')
  submitEvaluation(
    @CurrentUser() user: AuthenticatedUser,
    @Param('interviewId', ParseUUIDPipe) interviewId: string,
    @Body() dto: SubmitInterviewEvaluationDto,
  ) {
    return this.interviews.submitEvaluation(user.id, interviewId, dto);
  }

  @Patch('interviews/:interviewId/attendance')
  recordAttendance(@CurrentUser() user: AuthenticatedUser, @Param('interviewId', ParseUUIDPipe) interviewId: string, @Body() dto: RecordInterviewAttendanceDto) {
    return this.interviews.recordAttendance(user.id, interviewId, dto.outcome);
  }
}
