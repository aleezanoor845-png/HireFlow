import { BadRequestException, ConflictException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { USER_ROLES, USER_STATUSES } from '../common/roles';
import { CandidateProfile } from '../candidate/entities/candidate-profile.entity';
import { User } from '../users/entities/user.entity';
import { UsersService } from '../users/users.service';
import { AUTH_TOKEN_AUDIENCE, AUTH_TOKEN_ISSUER } from './auth.constants';
import { getJwtSecret } from './auth.config';
import type { AuthenticatedUser } from './auth.types';
import { LoginDto } from './dto/login.dto';
import { RegisterCandidateDto } from './dto/register-candidate.dto';
import { hashPassword, verifyPassword } from './password-hasher';
import { normalizePersonName } from './name-validation';
import { UpdateAccountProfileDto } from './dto/update-account-profile.dto';

const MAX_PASSWORD_BYTES = 512;

@Injectable()
export class AuthService {
  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    private readonly users: UsersService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async registerAccount(dto: RegisterCandidateDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.users.findByEmail(email);
    if (existing?.role === USER_ROLES.CANDIDATE && existing.status === USER_STATUSES.PENDING) {
      throw new ConflictException('This email matches a pending Candidate identity. Account claiming requires a separately approved verification process.');
    }
    if (existing) throw new ConflictException('An account with this email already exists.');
    if (Buffer.byteLength(dto.password, 'utf8') > MAX_PASSWORD_BYTES) {
      throw new BadRequestException('Password is too long.');
    }

    const passwordHash = await hashPassword(dto.password);
    try {
      const user = await this.dataSource.transaction(async (manager) => {
        const users = manager.getRepository(User);
        const profiles = manager.getRepository(CandidateProfile);
        const created = await users.save(users.create({
          email,
          fullName: normalizePersonName(dto.fullName),
          passwordHash,
          role: dto.role,
          status: dto.role === USER_ROLES.CANDIDATE ? USER_STATUSES.ACTIVE : USER_STATUSES.PENDING,
          requestedCompanyName: dto.role === USER_ROLES.RECRUITER ? dto.requestedCompanyName?.trim().replace(/\s+/g, ' ') ?? null : null,
        }));
        if (created.role === USER_ROLES.CANDIDATE) {
          await profiles.save(profiles.create({ userId: created.id }));
        }
        return created;
      });
      if (user.status === USER_STATUSES.PENDING) {
        return { pendingApproval: true, user: this.toPublicUser(user) };
      }
      return this.createSessionResponse(user);
    } catch (error) {
      const dbError = error as { code?: string; driverError?: { code?: string; constraint?: string } };
      const code = dbError.driverError?.code ?? dbError.code;
      const constraint = dbError.driverError?.constraint ?? '';
      if (code === '23505' && constraint.includes('email')) {
        throw new ConflictException('An account with this email already exists.');
      }
      if (code === '23505' && (constraint.includes('candidate_profile') || constraint.includes('user_id'))) {
        throw new ConflictException('This identity is associated with a legacy Candidate profile. Account claiming requires a separately approved verification process.');
      }
      throw error;
    }
  }

  async login(dto: LoginDto) {
    if (Buffer.byteLength(dto.password, 'utf8') > MAX_PASSWORD_BYTES) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    const account = await this.users.findByEmailForAuthentication(dto.email);
    const passwordMatches = await verifyPassword(dto.password, account?.passwordHash);
    if (!account || !passwordMatches || account.status !== USER_STATUSES.ACTIVE) {
      throw new UnauthorizedException('Invalid email or password.');
    }
    if (account.role !== dto.role) {
      throw new ForbiddenException('These credentials do not match the selected workspace. Choose the role assigned to your account or contact your administrator.');
    }
    return this.createSessionResponse(account);
  }

  async updateProfile(userId: string, dto: UpdateAccountProfileDto) {
    const user = await this.users.updateFullName(userId, dto.fullName);
    if (!user) throw new UnauthorizedException('Your account is no longer available. Sign in again.');
    return { user: this.toPublicUser(user) };
  }

  private async createSessionResponse(account: User) {
    const role = account.role;
    const accessToken = await this.jwt.signAsync({ sub: account.id, role }, {
      secret: getJwtSecret(this.config),
      issuer: AUTH_TOKEN_ISSUER,
      audience: AUTH_TOKEN_AUDIENCE,
      expiresIn: 900,
      algorithm: 'HS256',
    });
    return { accessToken, user: this.toPublicUser(account) };
  }

  toPublicUser(account: User): AuthenticatedUser {
    return {
      id: account.id,
      sub: account.id,
      email: account.email,
      fullName: account.fullName,
      role: account.role,
    };
  }
}
