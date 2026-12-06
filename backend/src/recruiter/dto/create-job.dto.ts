import { Transform, Type } from 'class-transformer';
import { ArrayUnique, IsArray, IsDateString, IsIn, IsOptional, IsString, IsUUID, Matches, MaxLength, MinLength } from 'class-validator';
import type { EmploymentType, WorkMode } from '../entities/job.entity';

export class CreateJobDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value)
  @IsString()
  @MinLength(3)
  @MaxLength(160)
  title!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(40)
  @MaxLength(12000)
  description!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value)
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  @Matches(/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .,'’()\/-]*$/u, { message: 'Enter a city, region, or country using valid location characters.' })
  location!: string;

  @IsIn(['FULL_TIME', 'PART_TIME', 'CONTRACT', 'INTERNSHIP'])
  employmentType!: EmploymentType;

  @IsIn(['REMOTE', 'HYBRID', 'ON_SITE'])
  workMode!: WorkMode;

  @IsOptional()
  @IsDateString()
  deadline?: string;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsUUID('all', { each: true })
  requiredSkillIds?: string[];
}
