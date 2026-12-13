import { Transform, Type } from 'class-transformer';
import { ArrayUnique, IsArray, IsDateString, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength, Validate, ValidateNested } from 'class-validator';
import { isValidApplicationDeadline } from './application-deadline.validator';
import type { EmploymentType, JobStatus, WorkMode } from '../entities/job.entity';
import { JobSkillRequirementDto, skillRequirementKey } from './job-skill-requirement.dto';

export class UpdateJobDto {
  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value)
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  @Matches(/^(?=(?:.*\p{L}){3})[\p{L}\p{M}\p{N} .&/+()'’\-]{3,160}$/u, { message: 'Enter a meaningful job title with at least three letters.' })
  @Matches(/^(?!.*(.)\1{3,})[\s\S]+$/u, { message: 'Avoid repeated placeholder characters in the job title.' })
  title?: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(40)
  @MaxLength(12000)
  @Matches(/^(?=(?:[\s\S]*\p{L}){12})(?![\s\S]*(.)\1{8,})[\s\S]{40,12000}$/u, { message: 'Describe the role with meaningful detail rather than repeated characters.' })
  description?: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value)
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  @Matches(/^(?=(?:.*\p{L}){3})[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .,'’()\/-]*$/u, { message: 'Enter a city, region, or country with at least three letters.' })
  location?: string;

  @IsOptional()
  @IsIn(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP'])
  employmentType?: EmploymentType;

  @IsOptional()
  @IsIn(['REMOTE', 'HYBRID', 'ON_SITE'])
  workMode?: WorkMode;

  @IsOptional()
  @IsDateString()
  @Validate(isValidApplicationDeadline)
  deadline?: string | null;

  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED', 'CLOSED'])
  status?: JobStatus;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  requiredSkillIds?: string[];

  @IsOptional() @IsArray() @ArrayUnique(skillRequirementKey) @ValidateNested({ each: true }) @Type(() => JobSkillRequirementDto)
  skillRequirements?: JobSkillRequirementDto[];
}
