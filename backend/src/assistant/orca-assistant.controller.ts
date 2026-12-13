import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { OrcaChatDto } from './dto/orca-chat.dto';
import { OrcaAssistantService } from './orca-assistant.service';

@Controller('assistant/orca')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CANDIDATE', 'RECRUITER', 'INTERVIEWER')
export class OrcaAssistantController {
  constructor(private readonly assistant: OrcaAssistantService) {}

  @Get('status') status() { return this.assistant.status(); }

  @Post('chat') chat(@CurrentUser() user: AuthenticatedUser, @Body() dto: OrcaChatDto) {
    return this.assistant.chat(user, dto);
  }
}
