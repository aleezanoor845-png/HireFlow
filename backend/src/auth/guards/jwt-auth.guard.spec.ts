import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { USER_ROLES, USER_STATUSES } from '../../common/roles';
import { JwtAuthGuard } from './jwt-auth.guard';

describe('JwtAuthGuard', () => {
  const secret = 'test-only-secret-with-at-least-32-characters';
  const userId = '3f11df2a-1a30-4d87-8b44-451f8d066001';
  const jwt = new JwtService({ secret });
  const contextFor = (request: any) => ({ switchToHttp: () => ({ getRequest: () => request }) }) as ExecutionContext;
  const activeUser = { id: userId, email: 'candidate@example.com', fullName: 'Candidate', role: USER_ROLES.CANDIDATE, status: USER_STATUSES.ACTIVE };
  const makeGuard = (user: any = activeUser) => new JwtAuthGuard(jwt, { findById: jest.fn().mockResolvedValue(user) } as never);
  const token = (claims: Record<string, unknown> = {}, options: Record<string, unknown> = {}) => jwt.signAsync(
    { sub: userId, role: USER_ROLES.CANDIDATE, ...claims },
    { secret, issuer: 'hireflow-api', audience: 'hireflow-web', expiresIn: 900, algorithm: 'HS256', ...options } as never,
  );

  it('verifies token and loads current role/status from the database', async () => {
    const bearer = await token({ role: USER_ROLES.ADMIN });
    const request: any = { headers: { authorization: `Bearer ${bearer}` } };
    expect(await makeGuard().canActivate(contextFor(request))).toBe(true);
    expect(request.user).toMatchObject({ id: userId, role: USER_ROLES.CANDIDATE, email: activeUser.email });
  });

  it('rejects a missing token', async () => {
    await expect(makeGuard().canActivate(contextFor({ headers: {} }))).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an invalid signature', async () => {
    const invalid = await new JwtService({ secret: 'a-different-secret-that-is-long-enough' }).signAsync({ sub: userId, role: USER_ROLES.CANDIDATE }, { issuer: 'hireflow-api', audience: 'hireflow-web' });
    await expect(makeGuard().canActivate(contextFor({ headers: { authorization: `Bearer ${invalid}` } }))).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an expired token', async () => {
    const expired = await token({}, { expiresIn: -1 });
    await expect(makeGuard().canActivate(contextFor({ headers: { authorization: `Bearer ${expired}` } }))).rejects.toThrow(UnauthorizedException);
  });

  it('rejects incorrect issuer and audience claims', async () => {
    const wrongIssuer = await token({}, { issuer: 'other-api' });
    const wrongAudience = await token({}, { audience: 'other-web' });
    await expect(makeGuard().canActivate(contextFor({ headers: { authorization: `Bearer ${wrongIssuer}` } }))).rejects.toThrow(UnauthorizedException);
    await expect(makeGuard().canActivate(contextFor({ headers: { authorization: `Bearer ${wrongAudience}` } }))).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a missing database User and a non-active account', async () => {
    const bearer = await token();
    await expect(makeGuard(null).canActivate(contextFor({ headers: { authorization: `Bearer ${bearer}` } }))).rejects.toThrow(UnauthorizedException);
    await expect(makeGuard({ ...activeUser, status: USER_STATUSES.SUSPENDED }).canActivate(contextFor({ headers: { authorization: `Bearer ${bearer}` } }))).rejects.toThrow(UnauthorizedException);
  });

  it('does not convert database service failures into unauthorized responses', async () => {
    const bearer = await token();
    const databaseError = new Error('database unavailable');
    const guard = new JwtAuthGuard(jwt, { findById: jest.fn().mockRejectedValue(databaseError) } as never);
    await expect(guard.canActivate(contextFor({ headers: { authorization: `Bearer ${bearer}` } }))).rejects.toBe(databaseError);
  });
});
