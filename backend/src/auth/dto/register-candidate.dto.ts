import { Transform } from 'class-transformer';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterCandidateDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @Transform(({ value }) => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value)
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  @Matches(/^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u, { message: 'Enter a name using letters and normal name punctuation.' })
  fullName!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}
