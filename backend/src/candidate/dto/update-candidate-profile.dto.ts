import { Transform } from 'class-transformer';
import { IsNumber, IsOptional, IsString, IsUrl, Max, MaxLength, Min } from 'class-validator';

export class UpdateCandidateProfileDto {
  @IsOptional() @IsString() @MaxLength(120) currentTitle?: string | null;
  @IsOptional() @IsString() @MaxLength(160) location?: string | null;
  @IsOptional() @IsString() @MaxLength(40) phoneNumber?: string | null;
  @IsOptional() @IsString() @MaxLength(2000) professionalSummary?: string | null;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 1 }) @Min(0) @Max(60) yearsExperience?: number | null;
  @Transform(({ value }) => value === '' ? null : value) @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(400) linkedinUrl?: string | null;
  @Transform(({ value }) => value === '' ? null : value) @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(400) portfolioUrl?: string | null;
}
