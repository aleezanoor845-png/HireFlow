import { Body, Controller, Delete, Get, Header, Param, ParseUUIDPipe, Patch, Post, Query, Req, StreamableFile, UploadedFile, UseFilters, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { CandidateService } from './candidate.service';
import { CandidateIdentityGuard } from './guards/candidate-identity.guard';
import { UpdateCandidateProfileDto } from './dto/update-candidate-profile.dto';
import { AddCandidateSkillDto } from './dto/add-candidate-skill.dto';
import { JobSearchDto } from './dto/job-search.dto';
import { CandidateCvService, MAX_CV_UPLOAD_BYTES } from './services/candidate-cv.service';
import { CandidateCvUploadFilter } from './filters/candidate-cv-upload.filter';

type RequestWithCandidate = Request & { candidateUserId: string; candidateDisplayName?: string };

@Controller('candidate')
@UseGuards(CandidateIdentityGuard)
export class CandidateController {
  constructor(private readonly candidates: CandidateService, private readonly cvs: CandidateCvService) {}

  @Get('me/dashboard') dashboard(@Req() req: RequestWithCandidate) { return this.candidates.getDashboard(req.candidateUserId, req.candidateDisplayName); }
  @Get('me/profile') profile(@Req() req: RequestWithCandidate) { return this.candidates.getProfile(req.candidateUserId); }
  @Patch('me/profile') updateProfile(@Req() req: RequestWithCandidate, @Body() dto: UpdateCandidateProfileDto) { return this.candidates.updateProfile(req.candidateUserId, dto); }

  @Get('skills/catalog') skillCatalog() { return this.candidates.listSkillCatalog(); }
  @Get('me/skills') skills(@Req() req: RequestWithCandidate) { return this.candidates.listSkills(req.candidateUserId); }
  @Post('me/skills') addSkill(@Req() req: RequestWithCandidate, @Body() dto: AddCandidateSkillDto) { return this.candidates.addSkill(req.candidateUserId, dto.skillId); }
  @Delete('me/skills/:skillId') removeSkill(@Req() req: RequestWithCandidate, @Param('skillId', ParseUUIDPipe) skillId: string) { return this.candidates.removeSkill(req.candidateUserId, skillId); }

  @Post('me/cv')
  @UseFilters(CandidateCvUploadFilter)
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: MAX_CV_UPLOAD_BYTES, files: 1 } }))
  uploadCv(@Req() req: RequestWithCandidate, @UploadedFile() file: Express.Multer.File) { return this.cvs.upload(req.candidateUserId, file); }

  @Get('me/cv')
  @Header('Cache-Control', 'private, no-store')
  async downloadCv(@Req() req: RequestWithCandidate) {
    const cv = await this.cvs.download(req.candidateUserId);
    return new StreamableFile(cv.file, { type: cv.mimeType, disposition: `attachment; filename*=UTF-8''${encodeURIComponent(cv.originalName)}` });
  }

  @Delete('me/cv') removeCv(@Req() req: RequestWithCandidate) { return this.cvs.remove(req.candidateUserId); }

  @Get('jobs') jobs(@Query() query: JobSearchDto) { return this.candidates.searchJobs(query); }
  @Get('jobs/:jobId') job(@Param('jobId') jobId: string) { return this.candidates.getJob(jobId); }
  @Post('jobs/:jobId/applications') apply(@Req() req: RequestWithCandidate, @Param('jobId') jobId: string) { return this.candidates.apply(req.candidateUserId, jobId); }
  @Get('me/applications') applications(@Req() req: RequestWithCandidate) { return this.candidates.listApplications(req.candidateUserId); }
  @Get('me/applications/:applicationId') application(@Req() req: RequestWithCandidate, @Param('applicationId') id: string) { return this.candidates.getApplication(req.candidateUserId, id); }
  @Get('me/interviews') interviews(@Req() req: RequestWithCandidate) { return this.candidates.getInterviews(req.candidateUserId); }
}
