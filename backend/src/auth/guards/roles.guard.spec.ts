import { ExecutionContext } from '@nestjs/common';
import { USER_ROLES } from '../../common/roles';
import { ROLES_METADATA_KEY } from '../decorators/roles.decorator';
import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  const contextFor = (role?: string) => ({
    getHandler: () => 'handler', getClass: () => 'controller',
    switchToHttp: () => ({ getRequest: () => ({ user: role ? { role } : undefined }) }),
  }) as unknown as ExecutionContext;

  it.each(Object.values(USER_ROLES))('allows an explicitly permitted %s role', (role) => {
    const reflector = { getAllAndOverride: jest.fn().mockReturnValue([role]) };
    expect(new RolesGuard(reflector as never).canActivate(contextFor(role))).toBe(true);
    expect(reflector.getAllAndOverride).toHaveBeenCalledWith(ROLES_METADATA_KEY, ['handler', 'controller']);
  });

  it.each(Object.values(USER_ROLES))('denies %s when another role is required', (role) => {
    const required = role === USER_ROLES.CANDIDATE ? USER_ROLES.ADMIN : USER_ROLES.CANDIDATE;
    expect(new RolesGuard({ getAllAndOverride: () => [required] } as never).canActivate(contextFor(role))).toBe(false);
  });

  it('allows routes without role metadata', () => {
    expect(new RolesGuard({ getAllAndOverride: () => undefined } as never).canActivate(contextFor())).toBe(true);
  });
});
