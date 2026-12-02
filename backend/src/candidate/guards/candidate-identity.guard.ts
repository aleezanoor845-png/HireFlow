import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { USER_ROLES } from '../../common/roles';

type CandidateRequest = Request & { headers: Record<string, string | string[] | undefined>; user?: { id?: string; sub?: string; role?: string; fullName?: string; name?: string; displayName?: string }; candidateUserId?: string; candidateDisplayName?: string };

@Injectable()
export class CandidateIdentityGuard implements CanActivate {
  constructor(private readonly jwtAuth: JwtAuthGuard, private readonly config: ConfigService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<CandidateRequest>();
    const authorization = request.headers?.authorization;
    if (authorization) await this.jwtAuth.canActivate(context);
    const user = authorization ? request.user : undefined;
    if (user?.id || user?.sub) {
      if (user.role?.toUpperCase() !== USER_ROLES.CANDIDATE) throw new ForbiddenException('This endpoint is for candidate accounts.');
      request.candidateUserId = user.id ?? user.sub;
      request.candidateDisplayName = user.fullName ?? user.displayName ?? user.name;
      return true;
    }
    if (!authorization && this.config.get('NODE_ENV') === 'development' && this.config.get('CANDIDATE_DEV_MODE') === 'true') {
      request.candidateUserId = this.config.get('CANDIDATE_DEV_USER_ID');
      request.candidateDisplayName = this.config.get('CANDIDATE_DEV_DISPLAY_NAME');
      if (request.candidateUserId) return true;
    }
    throw new UnauthorizedException('Sign in with a candidate account to continue.');
  }
}
