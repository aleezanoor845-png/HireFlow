import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { CandidateIdentityGuard } from './candidate-identity.guard';

describe('CandidateIdentityGuard', () => {
  const candidateId = '3f11df2a-1a30-4d87-8b44-451f8d066001';
  const contextFor = (request: Record<string, any>) => ({ switchToHttp: () => ({ getRequest: () => request }) }) as ExecutionContext;

  it('uses the shared candidate identity and display name', () => {
    const guard = new CandidateIdentityGuard({ get: () => undefined } as never);
    const request = { user: { id: candidateId, role: 'CANDIDATE', name: 'Aleeza' } };
    expect(guard.canActivate(contextFor(request))).toBe(true);
    expect(request).toMatchObject({ candidateUserId: candidateId, candidateDisplayName: 'Aleeza' });
  });

  it('blocks a non-candidate account', () => {
    const guard = new CandidateIdentityGuard({ get: () => undefined } as never);
    expect(() => guard.canActivate(contextFor({ user: { id: candidateId, role: 'RECRUITER' } }))).toThrow(ForbiddenException);
  });

  it('blocks an authenticated identity when its role is missing', () => {
    const guard = new CandidateIdentityGuard({ get: () => undefined } as never);
    expect(() => guard.canActivate(contextFor({ user: { id: candidateId } }))).toThrow(ForbiddenException);
  });

  it('does not allow an unauthenticated request outside candidate development mode', () => {
    const guard = new CandidateIdentityGuard({ get: () => undefined } as never);
    expect(() => guard.canActivate(contextFor({}))).toThrow(UnauthorizedException);
  });
});
