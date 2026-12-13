import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

export class ReviewAccountDto {
  @IsIn(['APPROVE', 'REJECT'])
  decision!: 'APPROVE' | 'REJECT';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class AdminAccountQueryDto {
  @IsOptional() @IsIn(['CANDIDATE', 'RECRUITER', 'INTERVIEWER']) role?: string;
  @IsOptional() @IsIn(['PENDING', 'ACTIVE', 'SUSPENDED', 'REJECTED']) status?: string;
  @IsOptional() @IsString() @MaxLength(120) search?: string;
  @IsOptional() @IsIn(['name', 'email', 'createdAt', 'status']) sortBy = 'createdAt';
  @IsOptional() @IsIn(['asc', 'desc']) direction = 'desc';
  @IsOptional() @Transform(({ value }) => value === undefined ? undefined : Number(value)) @IsInt() @Min(1) page = 1;
  @IsOptional() @Transform(({ value }) => value === undefined ? undefined : Number(value)) @IsInt() @Min(1) @Max(100) pageSize = 20;
}