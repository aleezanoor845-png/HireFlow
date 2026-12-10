import { Transform } from 'class-transformer';
import { IsInt, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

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
}
