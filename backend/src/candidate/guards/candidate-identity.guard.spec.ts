import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { USER_ROLES } from '../../common/roles';
import { CandidateIdentityGuard } from './candidate-identity.guard';

describe('CandidateIdentityGuard', () => {
  const candidateId = '3f11df2a-1a30-4d87-8b44-451f8d066001';
  const contextFor = (request: Record<string, any>) => ({ switchToHttp: () => ({ getRequest: () => request }) }) as ExecutionContext;
  const configFor = (values: Record<string, string>) => ({ get: (key: string) => values[key] }) as never;

  it('uses the verified shared candidate identity and name', async () => {
    const jwt = { canActivate: jest.fn(async (context: ExecutionContext) => {
      const request = context.switchToHttp().getRequest<any>();
      request.user = { id: candidateId, role: USER_ROLES.CANDIDATE, fullName: 'Aleeza' };
      return true;
    }) };
    const guard = new CandidateIdentityGuard(jwt as never, configFor({}));
    const request: any = { headers: { authorization: 'Bearer valid' } };
    expect(await guard.canActivate(contextFor(request))).toBe(true);
    expect(jwt.canActivate).toHaveBeenCalled();
    expect(request).toMatchObject({ candidateUserId: candidateId, candidateDisplayName: 'Aleeza' });
  });

  it.each([USER_ROLES.RECRUITER, USER_ROLES.INTERVIEWER, USER_ROLES.ADMIN])('blocks a verified %s account', async (role) => {
    const jwt = { canActivate: jest.fn(async (context: ExecutionContext) => {
      context.switchToHttp().getRequest<any>().user = { id: candidateId, role };
      return true;
    }) };
    const guard = new CandidateIdentityGuard(jwt as never, configFor({}));
    await expect(guard.canActivate(contextFor({ headers: { authorization: 'Bearer valid' } }))).rejects.toThrow(ForbiddenException);
  });

  it('rejects an invalid bearer token without falling back to development identity', async () => {
    const guard = new CandidateIdentityGuard({ canActivate: async () => { throw new UnauthorizedException(); } } as never, configFor({ CANDIDATE_DEV_MODE: 'true' }));
    await expect(guard.canActivate(contextFor({ headers: { authorization: 'Bearer invalid' } }))).rejects.toThrow(UnauthorizedException);
  });

  it('allows the configured development identity only outside production', async () => {
    const guard = new CandidateIdentityGuard({ canActivate: jest.fn() } as never, configFor({ NODE_ENV: 'development', CANDIDATE_DEV_MODE: 'true', CANDIDATE_DEV_USER_ID: candidateId, CANDIDATE_DEV_DISPLAY_NAME: 'Local Candidate' }));
    const request: any = { headers: {} };
    expect(await guard.canActivate(contextFor(request))).toBe(true);
    expect(request.candidateUserId).toBe(candidateId);
  });

  it('rejects development identity fallback in production', async () => {
    const guard = new CandidateIdentityGuard({ canActivate: jest.fn() } as never, configFor({ NODE_ENV: 'production', CANDIDATE_DEV_MODE: 'true', CANDIDATE_DEV_USER_ID: candidateId }));
    await expect(guard.canActivate(contextFor({ headers: {} }))).rejects.toThrow(UnauthorizedException);
  });
});
