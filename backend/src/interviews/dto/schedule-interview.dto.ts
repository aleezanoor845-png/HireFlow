import { Transform } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, ArrayUnique, IsArray, IsDateString, IsIn, IsInt, IsOptional, IsString, IsUrl, IsUUID, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { INTERVIEW_TYPES, type InterviewType } from '../entities/interview.entity';

export class ScheduleInterviewDto {
  @IsDateString({ strict: true })
  @Matches(/(?:Z|[+-]\d{2}:\d{2})$/i, { message: 'Provide the interview start time with a timezone.' })
  startsAt!: string;

  @IsInt()
  @Min(15)
  @Max(240)
  durationMinutes!: number;

  @IsIn(INTERVIEW_TYPES)
  interviewType!: InterviewType;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @MinLength(3)
  @MaxLength(240)
  @Matches(/^(?=.*\p{L})[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} .,'’()#\/-]*$/u, { message: 'Enter a real office address or location with at least one letter.' })
  location?: string;

  @IsOptional()
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsUrl({ protocols: ['https'], require_protocol: true })
  @MaxLength(500)
  meetingUrl?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ArrayUnique()
  @IsUUID('all', { each: true })
  interviewerIds!: string[];

  @IsOptional()
  @IsUUID()
  interviewKitId?: string;
}
