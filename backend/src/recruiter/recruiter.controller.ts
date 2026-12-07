import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { AuthenticatedUser } from '../auth/auth.types';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { USER_ROLES } from '../common/roles';
import { CreateCompanyDto } from './dto/create-company.dto';
import { CreateJobDto } from './dto/create-job.dto';
import { UpdateApplicationStageDto } from './dto/update-application-stage.dto';
import { UpdateCompanyDto } from './dto/update-company.dto';
import { UpdateJobDto } from './dto/update-job.dto';
import { RecruiterService } from './recruiter.service';

@Controller('recruiter')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(USER_ROLES.RECRUITER)
export class RecruiterController {
  constructor(private readonly recruiters: RecruiterService) {}

  @Get('me/dashboard') dashboard(@CurrentUser() user: AuthenticatedUser) { return this.recruiters.dashboard(user.id); }
  @Get('me/companies') companies(@CurrentUser() user: AuthenticatedUser) { return this.recruiters.listCompanies(user.id); }
  @Post('companies') createCompany(@CurrentUser() user: AuthenticatedUser, @Body() dto: CreateCompanyDto) { return this.recruiters.createCompany(user.id, dto); }
  @Get('companies/:companyId') company(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string) { return this.recruiters.getCompany(user.id, companyId); }
  @Patch('companies/:companyId') updateCompany(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string, @Body() dto: UpdateCompanyDto) { return this.recruiters.updateCompany(user.id, companyId, dto); }

  @Get('skills') skills() { return this.recruiters.listSkills(); }
  @Get('companies/:companyId/jobs') jobs(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string) { return this.recruiters.listJobs(user.id, companyId); }
  @Post('companies/:companyId/jobs') createJob(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string, @Body() dto: CreateJobDto) { return this.recruiters.createJob(user.id, companyId, dto); }
  @Patch('companies/:companyId/jobs/:jobId') updateJob(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string, @Param('jobId', ParseUUIDPipe) jobId: string, @Body() dto: UpdateJobDto) { return this.recruiters.updateJob(user.id, companyId, jobId, dto); }
  @Delete('companies/:companyId/jobs/:jobId') deleteJob(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string, @Param('jobId', ParseUUIDPipe) jobId: string) { return this.recruiters.deleteJob(user.id, companyId, jobId); }

  @Get('companies/:companyId/applications') applications(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string, @Query('jobId', new ParseUUIDPipe({ optional: true })) jobId?: string) { return this.recruiters.listApplications(user.id, companyId, jobId); }
  @Patch('companies/:companyId/applications/:applicationId/stage') updateStage(@CurrentUser() user: AuthenticatedUser, @Param('companyId', ParseUUIDPipe) companyId: string, @Param('applicationId', ParseUUIDPipe) applicationId: string, @Body() dto: UpdateApplicationStageDto) { return this.recruiters.updateApplicationStage(user.id, companyId, applicationId, dto); }
}
