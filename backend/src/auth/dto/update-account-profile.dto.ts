import { Transform } from 'class-transformer';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { normalizePersonName, personNamePattern } from '../name-validation';

export class UpdateAccountProfileDto {
  @Transform(({ value }) => typeof value === 'string' ? normalizePersonName(value) : value)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  @Matches(personNamePattern, { message: 'Enter a valid name with letters and standard name punctuation.' })
  fullName!: string;
}
