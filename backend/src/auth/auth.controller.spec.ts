import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

describe('AuthController HTTP contract', () => {
  const auth = { registerCandidate: jest.fn(), login: jest.fn() };
  let app: INestApplication;

  beforeAll(async () => {
    const builder = Test.createTestingModule({
      controllers: [AuthController],
      providers: [{ provide: AuthService, useValue: auth }],
    });
    const module = await builder.overrideGuard(JwtAuthGuard).useValue({ canActivate: jest.fn(() => true) }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => { if (app) await app.close(); });
  beforeEach(() => jest.clearAllMocks());

  it('registers through the Candidate-only public contract and normalizes email', async () => {
    auth.registerCandidate.mockResolvedValue({ accessToken: 'token', user: { role: 'CANDIDATE' } });
    await request(app.getHttpServer()).post('/api/auth/register').send({ email: ' User@Example.com ', fullName: 'User Name', password: 'long-secure-passphrase' })
      .expect(201).expect({ accessToken: 'token', user: { role: 'CANDIDATE' } });
    expect(auth.registerCandidate).toHaveBeenCalledWith(expect.objectContaining({ email: 'user@example.com' }));
  });

  it('rejects attempts to supply a role or other unrecognized registration fields', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'user@example.com', fullName: 'User Name', password: 'long-secure-passphrase', role: 'ADMIN' }).expect(400);
    expect(auth.registerCandidate).not.toHaveBeenCalled();
  });

  it('rejects invalid registration data before calling the service', async () => {
    await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'bad', fullName: '', password: 'short' }).expect(400);
    await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'user@example.com', fullName: '12345', password: 'long-secure-passphrase' }).expect(400);
    await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'user@example.com', fullName: '!!!!', password: 'long-secure-passphrase' }).expect(400);
    expect(auth.registerCandidate).not.toHaveBeenCalled();
  });

  it('accepts international names with accents and hyphens', async () => {
    auth.registerCandidate.mockResolvedValue({ accessToken: 'token', user: { role: 'CANDIDATE' } });
    await request(app.getHttpServer()).post('/api/auth/register').send({ email: 'user@example.com', fullName: 'Élodie García-Müller', password: 'long-secure-passphrase' }).expect(201);
    expect(auth.registerCandidate).toHaveBeenCalledWith(expect.objectContaining({ fullName: 'Élodie García-Müller' }));
  });

  it('normalizes login email and returns the authentication contract', async () => {
    auth.login.mockResolvedValue({ accessToken: 'token', user: { id: 'user-id', role: 'CANDIDATE' } });
    await request(app.getHttpServer()).post('/api/auth/login').send({ email: ' USER@Example.com ', password: 'long-secure-passphrase' })
      .expect(200).expect({ accessToken: 'token', user: { id: 'user-id', role: 'CANDIDATE' } });
    expect(auth.login).toHaveBeenCalledWith(expect.objectContaining({ email: 'user@example.com' }));
  });
});
