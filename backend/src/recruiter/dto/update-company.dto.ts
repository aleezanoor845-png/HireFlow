import { Transform } from 'class-transformer';
import { IsOptional, IsString, IsUrl, Matches, MaxLength, MinLength } from 'class-validator';

export class UpdateCompanyDto {
  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value)
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  @Matches(/^(?=.*[\p{L}\p{N}])[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .&,'’()\-]*$/u, { message: 'Use a company name with letters or numbers and standard punctuation.' })
  name?: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? (value.trim() || null) : value)
  @IsString()
  @MaxLength(5000)
  @Matches(/^(?:$|(?=(?:[\s\S]*\p{L}){12})(?![\s\S]*(.)\1{8,})[\s\S]{40,5000})$/u, { message: 'Describe your company with at least 40 meaningful characters.' })
  description?: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? (value.trim() ? (/^https?:\/\//i.test(value.trim()) ? value.trim() : `https://${value.trim()}`) : null) : value)
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(400)
  website?: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? (value.trim() || null) : value)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Matches(/^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} &,'’().\/-]*$/u, { message: 'Enter an industry using letters, numbers, spaces, and standard punctuation.' })
  industry?: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? (value.trim() || null) : value)
  @IsString()
  @MaxLength(160)
  @Matches(/^(?=(?:.*\p{L}){3})[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .,'’()\/-]*$/u, { message: 'Enter a city, region, or country with at least three letters.' })
  location?: string;
}
