import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { isUUID } from 'class-validator';
import { USER_ROLES, USER_STATUSES } from '../../common/roles';
import { UsersService } from '../../users/users.service';
import { AUTH_TOKEN_AUDIENCE, AUTH_TOKEN_ISSUER } from '../auth.constants';
import type { AuthenticatedRequest, AuthTokenPayload } from '../auth.types';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(private readonly jwt: JwtService, private readonly users: UsersService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const authorization = request.headers['authorization'];
    const match = typeof authorization === 'string' ? /^Bearer\s+(.+)$/i.exec(authorization) : null;
    if (!match) throw new UnauthorizedException('A valid access token is required.');

    let payload: AuthTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AuthTokenPayload>(match[1], {
        issuer: AUTH_TOKEN_ISSUER,
        audience: AUTH_TOKEN_AUDIENCE,
        algorithms: ['HS256'],
      });
    } catch {
      throw new UnauthorizedException('A valid access token is required.');
    }

    if (!payload || !isUUID(payload.sub) || !Object.values(USER_ROLES).includes(payload.role)) {
      throw new UnauthorizedException('A valid access token is required.');
    }

    const account = await this.users.findById(payload.sub);
    if (!account || account.status !== USER_STATUSES.ACTIVE) {
      throw new UnauthorizedException('A valid active account is required.');
    }

    request.user = {
      id: account.id,
      sub: account.id,
      email: account.email,
      fullName: account.fullName,
      role: account.role,
    };
    return true;
  }
}
