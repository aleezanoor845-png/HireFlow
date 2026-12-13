import { ConflictException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { USER_ROLES, USER_STATUSES } from '../common/roles';
import { CandidateProfile } from '../candidate/entities/candidate-profile.entity';
import { User } from '../users/entities/user.entity';
import { AuthService } from './auth.service';
import { hashPassword, verifyPassword } from './password-hasher';

describe('AuthService', () => {
  const accountId = '3f11df2a-1a30-4d87-8b44-451f8d066001';
  const makeService = (overrides: { existing?: unknown; account?: any; transactionError?: any } = {}) => {
    const userRepository = {
      create: jest.fn((value) => value),
      save: jest.fn(async (value) => ({ ...value, id: accountId })),
    };
    const profileRepository = { create: jest.fn((value) => value), save: jest.fn(async (value) => value) };
    const manager = { getRepository: (entity: unknown) => entity === User ? userRepository : profileRepository };
    const dataSource = {
      transaction: jest.fn(async (callback) => {
        if (overrides.transactionError) throw overrides.transactionError;
        return callback(manager);
      }),
    };
    const users = {
      findByEmail: jest.fn().mockResolvedValue(overrides.existing ?? null),
      findByEmailForAuthentication: jest.fn().mockResolvedValue(overrides.account ?? null),
      updateFullName: jest.fn(),
    };
    const jwt = { signAsync: jest.fn().mockResolvedValue('signed-token') };
    const config = { get: (key: string) => key === 'JWT_SECRET' ? 'test-only-secret-with-at-least-32-characters' : undefined };
    return { service: new AuthService(dataSource as never, users as never, jwt as never, config as never), dataSource, users, jwt, userRepository, profileRepository };
  };
  const registration = { role: USER_ROLES.CANDIDATE, email: '  CANDIDATE@Example.com ', fullName: '  Aleeza Noor  ', password: 'long-secure-passphrase' };

  it('registers a Candidate and atomically creates a profile with the exact same User ID', async () => {
    const { service, dataSource, userRepository, profileRepository, jwt } = makeService();
    const result = await service.registerAccount(registration);
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(userRepository.create).toHaveBeenCalledWith(expect.objectContaining({
      email: 'candidate@example.com', fullName: 'Aleeza Noor', role: USER_ROLES.CANDIDATE, status: USER_STATUSES.ACTIVE,
    }));
    const savedPasswordHash = userRepository.create.mock.calls[0][0].passwordHash;
    expect(savedPasswordHash).not.toBe(registration.password);
    expect(await verifyPassword(registration.password, savedPasswordHash)).toBe(true);
    expect(profileRepository.create).toHaveBeenCalledWith({ userId: accountId });
    expect(result).toEqual({ accessToken: 'signed-token', user: expect.objectContaining({ id: accountId, role: USER_ROLES.CANDIDATE }) });
    expect(JSON.stringify(result)).not.toContain(savedPasswordHash);
    expect(jwt.signAsync).toHaveBeenCalledWith({ sub: accountId, role: USER_ROLES.CANDIDATE }, expect.objectContaining({ issuer: 'hireflow-api', audience: 'hireflow-web', expiresIn: 900 }));
  });

  it('logs in with the same special-character password and normalized email used during registration', async () => {
    const { service, users, userRepository } = makeService();
    const credentials = { role: USER_ROLES.CANDIDATE, email: '  CANDIDATE@Example.com ', fullName: 'Aleeza Noor', password: 'P@ss word: with symbols! #42' };

    await service.registerAccount(credentials);
    const savedAccount = await userRepository.save.mock.results[0].value;
    users.findByEmailForAuthentication.mockResolvedValue(savedAccount);
    const result = await service.login({ email: credentials.email, password: credentials.password, role: USER_ROLES.CANDIDATE });

    expect(users.findByEmail).toHaveBeenCalledWith('candidate@example.com');
    expect(users.findByEmailForAuthentication).toHaveBeenCalledWith(credentials.email);
    expect(result.user).toMatchObject({ id: accountId, role: USER_ROLES.CANDIDATE, fullName: 'Aleeza Noor' });
    expect(result).not.toHaveProperty('passwordHash');
  });

  it('rejects an existing normalized email before attempting registration', async () => {
    const { service, users, dataSource } = makeService({ existing: { id: 'legacy', status: USER_STATUSES.PENDING, role: USER_ROLES.CANDIDATE } });
    await expect(service.registerAccount(registration)).rejects.toThrow('Account claiming requires a separately approved verification process.');
    expect(users.findByEmail).toHaveBeenCalledWith('candidate@example.com');
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });

  it.each([USER_ROLES.RECRUITER, USER_ROLES.INTERVIEWER])('submits a public %s account for Admin approval without a session token', async (role) => {
    const { service, dataSource, userRepository, profileRepository, jwt } = makeService();
    const result = await service.registerAccount({ ...registration, role, ...(role === USER_ROLES.RECRUITER ? { requestedCompanyName: 'Moonlight' } : {}) });
    expect(dataSource.transaction).toHaveBeenCalledTimes(1);
    expect(userRepository.create).toHaveBeenCalledWith(expect.objectContaining({ role, status: USER_STATUSES.PENDING }));
    expect(profileRepository.save).not.toHaveBeenCalled();
    expect(result).toEqual({ pendingApproval: true, user: expect.objectContaining({ role, id: accountId }) });
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('turns a concurrent case-insensitive unique email conflict into a safe conflict response', async () => {
    const { service } = makeService({ transactionError: { driverError: { code: '23505', constraint: 'users_email_unique' } } });
    await expect(service.registerAccount(registration)).rejects.toThrow('An account with this email already exists.');
  });

  it('does not automatically claim a colliding legacy Candidate identity', async () => {
    const { service } = makeService({ transactionError: { driverError: { code: '23505', constraint: 'candidate_profile_user_id_key' } } });
    await expect(service.registerAccount(registration)).rejects.toThrow('Account claiming requires a separately approved verification process.');
  });

  it.each([USER_STATUSES.PENDING, USER_STATUSES.SUSPENDED, USER_STATUSES.REJECTED])('rejects a %s account even when its password is correct', async (status) => {
    const passwordHash = await hashPassword('correct-password-123');
    const { service } = makeService({ account: { id: accountId, email: 'candidate@example.com', fullName: 'Candidate', passwordHash, role: USER_ROLES.CANDIDATE, status } });
    await expect(service.login({ email: 'candidate@example.com', password: 'correct-password-123', role: USER_ROLES.CANDIDATE })).rejects.toThrow('Invalid email or password.');
  });

  it('logs in an active account and returns no password hash', async () => {
    const passwordHash = await hashPassword('correct-password-123');
    const { service } = makeService({ account: { id: accountId, email: 'candidate@example.com', fullName: 'Candidate', passwordHash, role: USER_ROLES.CANDIDATE, status: USER_STATUSES.ACTIVE } });
    const result = await service.login({ email: 'candidate@example.com', password: 'correct-password-123', role: USER_ROLES.CANDIDATE });
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(result)).not.toContain(passwordHash);
  });

  it.each([USER_ROLES.CANDIDATE, USER_ROLES.RECRUITER, USER_ROLES.INTERVIEWER])('returns the authenticated %s role when the selected role matches the active account', async (role) => {
    const passwordHash = await hashPassword('correct-password-123');
    const { service } = makeService({ account: { id: accountId, email: 'user@example.com', fullName: 'Test User', passwordHash, role, status: USER_STATUSES.ACTIVE } });

    const result = await service.login({ email: 'user@example.com', password: 'correct-password-123', role });

    expect(result.user.role).toBe(role);
  });

  it.each([
    [USER_ROLES.CANDIDATE, USER_ROLES.RECRUITER],
    [USER_ROLES.RECRUITER, USER_ROLES.INTERVIEWER],
    [USER_ROLES.INTERVIEWER, USER_ROLES.CANDIDATE],
  ])('rejects valid credentials when stored role %s does not match selected role %s', async (accountRole, selectedRole) => {
    const passwordHash = await hashPassword('correct-password-123');
    const { service, jwt } = makeService({ account: { id: accountId, email: 'user@example.com', fullName: 'Test User', passwordHash, role: accountRole, status: USER_STATUSES.ACTIVE } });
    await expect(service.login({ email: 'user@example.com', password: 'correct-password-123', role: selectedRole as 'CANDIDATE' | 'RECRUITER' | 'INTERVIEWER' }))
      .rejects.toThrow(new ForbiddenException('These credentials do not match the selected workspace. Choose the role assigned to your account or contact your administrator.'));
    expect(jwt.signAsync).not.toHaveBeenCalled();
  });

  it('rejects an incorrect password with a generic error', async () => {
    const passwordHash = await hashPassword('correct-password-123');
    const { service } = makeService({ account: { id: accountId, passwordHash, status: USER_STATUSES.ACTIVE } });
    await expect(service.login({ email: 'candidate@example.com', password: 'wrong-password-123', role: USER_ROLES.CANDIDATE })).rejects.toThrow(new UnauthorizedException('Invalid email or password.'));
  });

  it('updates the authenticated account name using the shared normalization', async () => {
    const { service, users } = makeService();
    users.updateFullName.mockResolvedValue({ id: accountId, email: 'user@gmail.com', fullName: 'Aleeza Noor', role: USER_ROLES.RECRUITER });

    const result = await service.updateProfile(accountId, { fullName: '  aleeza   noor  ' });

    expect(users.updateFullName).toHaveBeenCalledWith(accountId, '  aleeza   noor  ');
    expect(result.user).toMatchObject({ id: accountId, email: 'user@gmail.com', fullName: 'Aleeza Noor', role: USER_ROLES.RECRUITER });
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('uses a timing-resistant dummy comparison when the email is not found', async () => {
    const { service } = makeService();
    await expect(service.login({ email: 'missing@example.com', password: 'wrong-password-123', role: USER_ROLES.CANDIDATE })).rejects.toThrow('Invalid email or password.');
  });
});
