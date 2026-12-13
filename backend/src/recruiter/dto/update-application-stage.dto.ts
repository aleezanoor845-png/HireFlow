import { Transform } from 'class-transformer';
import { IsDateString, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { APPLICATION_STATUSES, type ApplicationStatus } from '../entities/application.entity';

export class UpdateApplicationStageDto {
  @IsIn(APPLICATION_STATUSES)
  status!: ApplicationStatus;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MaxLength(1000)
  note?: string;

  @IsOptional() @IsString() @MaxLength(500) compensationDetails?: string;
  @IsOptional() @IsString() @MaxLength(40) employmentType?: string;
  @IsOptional() @IsDateString({ strict: true }) proposedStartDate?: string;
  @IsOptional() @IsDateString({ strict: true }) expiresAt?: string;
  @IsOptional() @IsString() @MaxLength(4000) additionalDetails?: string;
}
