import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OrcaAssistantController } from './orca-assistant.controller';
import { OrcaAssistantService } from './orca-assistant.service';
import { OpenAiProviderService } from './openai-provider.service';

@Module({
  imports: [AuthModule],
  controllers: [OrcaAssistantController],
  providers: [OrcaAssistantService, OpenAiProviderService],
  exports: [OpenAiProviderService],
})
export class AssistantModule {}
