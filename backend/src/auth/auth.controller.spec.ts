import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { AccountAvatarService } from './account-avatar.service';

describe('AuthController HTTP contract', () => {
  const auth = { registerAccount: jest.fn(), login: jest.fn() };
  const avatars = { upload: jest.fn(), get: jest.fn(), remove: jest.fn() };
  let app: INestApplication;

  beforeAll(async () => {
    const builder = Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: auth }, { provide: AccountAvatarService, useValue: avatars }],
    });
    const module = await builder.overrideGuard(JwtAuthGuard).useValue({ canActivate: jest.fn(() => true) }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => { if (app) await app.close(); });
  beforeEach(() => jest.clearAllMocks());

  it.each(['CANDIDATE', 'RECRUITER', 'INTERVIEWER'])('registers through the public %s account contract and normalizes email', async (role) => {
    const response = role === 'CANDIDATE' ? { accessToken: 'token', user: { role } } : { pendingApproval: true, user: { role } };
    auth.registerAccount.mockResolvedValue(response);
    await request(app.getHttpServer()).post('/api/auth/register').send({ role, requestedCompanyName: role === 'RECRUITER' ? 'Moonlight' : undefined, email: ' User@Example.com ', fullName: 'User Name', password: 'long-secure-passphrase' })
      .expect(201).expect(response);
    expect(auth.registerAccount).toHaveBeenCalledWith(expect.objectContaining({ email: 'user@example.com', role, ...(role === 'RECRUITER' ? { requestedCompanyName: 'Moonlight' } : {}) }));
  });

  it('requires a supported role selection on registration', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'user@gmail.com', fullName: 'User Name', password: 'long-secure-passphrase' }).expect(400);
    await request(app.getHttpServer()).post('/api/auth/register').send({ role: 'ADMIN', email: 'user@gmail.com', fullName: 'User Name', password: 'long-secure-passphrase' }).expect(400);
    expect(auth.registerAccount).not.toHaveBeenCalled();
  });

  it('rejects invalid registration data before calling the service', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send({ role: 'CANDIDATE', email: 'bad', fullName: '', password: 'short' }).expect(400);
    await request(app.getHttpServer()).post('/api/auth/register').send({ role: 'CANDIDATE', email: 'user@gmail.com', fullName: '12345', password: 'long-secure-passphrase' }).expect(400);
    await request(app.getHttpServer()).post('/api/auth/register').send({ role: 'CANDIDATE', email: 'user@gmail.com', fullName: '!!!!', password: 'long-secure-passphrase' }).expect(400);
    expect(auth.registerAccount).not.toHaveBeenCalled();
  });

  it('accepts international names with accents and hyphens', async () => {
    auth.registerAccount.mockResolvedValue({ accessToken: 'token', user: { role: 'CANDIDATE' } });
    await request(app.getHttpServer()).post('/api/auth/register').send({ role: 'CANDIDATE', email: 'elodie@gmail.com', fullName: 'Élodie García-Müller', password: 'long-secure-passphrase' }).expect(201);
    expect(auth.registerAccount).toHaveBeenCalledWith(expect.objectContaining({ fullName: 'Élodie García-Müller' }));
  });

  it.each(['aleeza@yahoo.com', 'aleeza@hotmail.com', 'aleeza@university.edu.pk'])('accepts a valid non-Gmail registration address: %s', async (email) => {
    auth.registerAccount.mockResolvedValue({ accessToken: 'token', user: { role: 'CANDIDATE' } });
    await request(app.getHttpServer()).post('/api/auth/register').send({ role: 'CANDIDATE', email: ` ${email.toUpperCase()} `, fullName: 'Eliza Noor', password: 'long-secure-passphrase' }).expect(201);
    expect(auth.registerAccount).toHaveBeenCalledWith(expect.objectContaining({ email }));
  });

  it('rejects short names and normalizes capitalization before registration', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send({ role: 'CANDIDATE', email: 'user@gmail.com', fullName: 'no', password: 'long-secure-passphrase' }).expect(400);
    auth.registerAccount.mockResolvedValue({ accessToken: 'token', user: { role: 'CANDIDATE' } });
    await request(app.getHttpServer()).post('/api/auth/register').send({ role: 'CANDIDATE', email: 'user@gmail.com', fullName: '  eliza   noor ', password: 'long-secure-passphrase' }).expect(201);
    expect(auth.registerAccount).toHaveBeenCalledWith(expect.objectContaining({ fullName: 'Eliza Noor' }));
  });

  it('normalizes login email and returns the authentication contract', async () => {
    const password = 'P@ss word: with symbols! #42';
    auth.login.mockResolvedValue({ accessToken: 'token', user: { id: 'user-id', role: 'CANDIDATE' } });
    await request(app.getHttpServer()).post('/api/auth/login').send({ role: 'CANDIDATE', email: ' USER@Example.com ', password })
      .expect(200).expect({ accessToken: 'token', user: { id: 'user-id', role: 'CANDIDATE' } });
    expect(auth.login).toHaveBeenCalledWith({ email: 'user@example.com', password, role: 'CANDIDATE' });
  });

  it('requires a supported role selection on login and permits provisioned Admin login', async () => {
    await request(app.getHttpServer()).post('/api/auth/login').send({ email: 'user@example.com', password: 'secret' }).expect(400);
    auth.login.mockResolvedValue({ accessToken: 'admin-token', user: { role: 'ADMIN' } });
    await request(app.getHttpServer()).post('/api/auth/login').send({ role: 'ADMIN', email: 'user@example.com', password: 'secret' }).expect(200);
    expect(auth.login).toHaveBeenCalledWith({ role: 'ADMIN', email: 'user@example.com', password: 'secret' });
  });
});
