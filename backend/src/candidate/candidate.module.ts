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

@Module({
  imports: [TypeOrmModule.forFeature([CandidateProfile, CandidateSkill]), AuthModule],
  controllers: [CandidateController],
  providers: [
    CandidateService,
    CandidateProfileService,
    CandidateSkillService,
    CandidateCvService,
    CandidateIdentityGuard,
    CandidateDemoPlatform,
    CandidateDemoSkillCatalog,
    { provide: CANDIDATE_PLATFORM, useExisting: CandidateDemoPlatform },
    { provide: SKILL_CATALOG, useExisting: CandidateDemoSkillCatalog },
  ],
  exports: [CandidateService],
})
export class CandidateModule {}
