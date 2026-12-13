import { Transform } from 'class-transformer';
import { IsEmail, IsIn, IsString, MaxLength } from 'class-validator';
import { USER_ROLES, type UserRole } from '../../common/roles';

export class LoginDto {
  @Transform(({ value }) => typeof value === 'string' ? value.trim().toLowerCase() : value)
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsIn([USER_ROLES.CANDIDATE, USER_ROLES.RECRUITER, USER_ROLES.INTERVIEWER, USER_ROLES.ADMIN])
  role!: UserRole;

  @IsString()
  @MaxLength(128)
  password!: string;
}
