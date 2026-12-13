import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { USER_ROLES } from '../../common/roles';
import { normalizePersonName, personNamePattern } from '../name-validation';

export class RegisterCandidateDto {
  @IsIn([USER_ROLES.CANDIDATE, USER_ROLES.RECRUITER, USER_ROLES.INTERVIEWER])
  role!: typeof USER_ROLES.CANDIDATE | typeof USER_ROLES.RECRUITER | typeof USER_ROLES.INTERVIEWER;

  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail({ require_tld: true, allow_ip_domain: false }, { message: 'Enter a valid email address with a properly formatted domain.' })
  @MaxLength(254)
  email!: string;

  @ValidateIf((value: RegisterCandidateDto) => value.role === USER_ROLES.RECRUITER)
  @IsString()
  @MinLength(2)
  @MaxLength(160)
  @Matches(/^(?=.*\p{L})[\p{L}\p{M}\p{N} .&'’()\-/]{2,160}$/u, { message: 'Enter the company name you are requesting to manage.' })
  requestedCompanyName?: string;

  @Transform(({ value }) => typeof value === 'string' ? normalizePersonName(value) : value)
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  @Matches(personNamePattern, { message: 'Enter at least three letters, using normal name punctuation.' })
  fullName!: string;

  @IsString()
  @MinLength(12)
  @MaxLength(128)
  password!: string;
}
