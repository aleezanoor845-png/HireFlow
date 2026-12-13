import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class JobSkillSuggestionsDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MinLength(3) @MaxLength(160)
  title!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString() @MinLength(40) @MaxLength(12000)
  @Matches(/^(?=(?:[\s\S]*\p{L}){12})[\s\S]+$/u)
  description!: string;
}
