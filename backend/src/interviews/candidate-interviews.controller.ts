import { Body, Controller, Param, ParseUUIDPipe, Patch, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { USER_ROLES } from '../common/roles';
import { CandidateInterviewResponseDto } from './dto/candidate-interview-response.dto';
import { InterviewsService } from './interviews.service';

@Controller('candidate')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(USER_ROLES.CANDIDATE)
export class CandidateInterviewsController {
  constructor(private readonly interviews: InterviewsService) {}

  @Patch('me/interviews/:interviewId/response')
  respond(@CurrentUser() user: AuthenticatedUser, @Param('interviewId', ParseUUIDPipe) interviewId: string, @Body() dto: CandidateInterviewResponseDto) {
    return this.interviews.respondAsCandidate(user.id, interviewId, dto);
  }
}
