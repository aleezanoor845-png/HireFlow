import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsString, MaxLength } from 'class-validator';
import { USER_ROLES } from '../../common/roles';

export class LoginDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsIn([USER_ROLES.CANDIDATE, USER_ROLES.RECRUITER, USER_ROLES.INTERVIEWER])
  role!: typeof USER_ROLES.CANDIDATE | typeof USER_ROLES.RECRUITER | typeof USER_ROLES.INTERVIEWER;

  @IsString()
  @MaxLength(128)
  password!: string;
}
