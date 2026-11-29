import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class JobSearchDto {
  @IsOptional() @IsString() search?: string;
  @IsOptional() @IsString() location?: string;
  @IsOptional() @IsIn(['Full-time', 'Part-time', 'Contract', 'Internship']) employmentType?: 'Full-time' | 'Part-time' | 'Contract' | 'Internship';
  @IsOptional() @IsIn(['Remote', 'Hybrid', 'On-site']) workMode?: 'Remote' | 'Hybrid' | 'On-site';
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) page = 1;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(50) limit = 12;
  @IsOptional() @IsIn(['newest', 'deadline']) sort: 'newest' | 'deadline' = 'newest';
}
