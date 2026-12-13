import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';

class CriterionRatingDto {
  @IsString() @MinLength(2) @MaxLength(80) criterion!: string;
  @IsInt() @Min(1) @Max(5) rating!: number;
  @IsOptional() @IsString() @MaxLength(1000) feedback?: string;
}

export class SubmitInterviewEvaluationDto {
  @IsInt()
  @Min(1)
  @Max(5)
  overallScore!: number;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(1)
  @MaxLength(5000)
  feedback!: string;

  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => CriterionRatingDto)
  criterionRatings?: CriterionRatingDto[];
  @IsOptional() @IsString() @MaxLength(2000) strengths?: string;
  @IsOptional() @IsString() @MaxLength(2000) concerns?: string;
  @IsOptional() @IsIn(['STRONG_HIRE', 'HIRE', 'HOLD', 'NO_HIRE']) recommendation?: 'STRONG_HIRE' | 'HIRE' | 'HOLD' | 'NO_HIRE';
}
