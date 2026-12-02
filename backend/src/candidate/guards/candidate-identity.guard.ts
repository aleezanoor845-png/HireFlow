import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { USER_ROLES } from '../../common/roles';

type CandidateRequest = Request & { user?: { id?: string; sub?: string; role?: string; name?: string; displayName?: string }; candidateUserId?: string; candidateDisplayName?: string };

@Injectable()
export class CandidateIdentityGuard implements CanActivate {
  constructor(private readonly config: ConfigService) {}
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<CandidateRequest>();
    const user = request.user;
    if (user?.id || user?.sub) {
      if (user.role?.toUpperCase() !== USER_ROLES.CANDIDATE) throw new ForbiddenException('This endpoint is for candidate accounts.');
      request.candidateUserId = user.id ?? user.sub;
      request.candidateDisplayName = user.displayName ?? user.name;
      return true;
    }
    if (this.config.get('CANDIDATE_DEV_MODE') === 'true') {
      request.candidateUserId = this.config.get('CANDIDATE_DEV_USER_ID');
      request.candidateDisplayName = this.config.get('CANDIDATE_DEV_DISPLAY_NAME');
      if (request.candidateUserId) return true;
    }
    throw new UnauthorizedException('Sign in with a candidate account to continue.');
  }
}
