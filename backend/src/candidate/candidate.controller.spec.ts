import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import request from 'supertest';
import { CandidateController } from './candidate.controller';
import { CandidateService } from './candidate.service';
import { CandidateCvService } from './services/candidate-cv.service';
import { CandidateIdentityGuard } from './guards/candidate-identity.guard';

describe('CandidateController HTTP routes', () => {
  const candidateId = '3f11df2a-1a30-4d87-8b44-451f8d066001';
  const candidates = {
    getProfile: jest.fn(),
    updateProfile: jest.fn(),
    listSkillCatalog: jest.fn(),
    listSkills: jest.fn(),
    addSkill: jest.fn(),
    removeSkill: jest.fn(),
    searchJobs: jest.fn(),
    getJob: jest.fn(),
    apply: jest.fn(),
    listApplications: jest.fn(),
    getApplication: jest.fn(),
    getInterviews: jest.fn(),
    getDashboard: jest.fn(),
  };
  let app: INestApplication;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CandidateController],
      providers: [
        { provide: CandidateService, useValue: candidates },
        { provide: CandidateCvService, useValue: { upload: jest.fn(), download: jest.fn() } },
        { provide: ConfigService, useValue: { get: (key: string) => key === 'CANDIDATE_DEV_MODE' ? 'true' : key === 'CANDIDATE_DEV_USER_ID' ? candidateId : undefined } },
      ],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
    await app.init();
  });

  afterAll(async () => { if (app) await app.close(); });
  beforeEach(() => jest.clearAllMocks());

  it('serves the candidate profile under the candidate API prefix', async () => {
    candidates.getProfile.mockResolvedValue({ id: 'profile-1', completion: 20 });
    await request(app.getHttpServer()).get('/api/candidate/me/profile').expect(200).expect({ id: 'profile-1', completion: 20 });
    expect(candidates.getProfile).toHaveBeenCalledWith(candidateId);
  });

  it('validates profile updates before calling the service', async () => {
    await request(app.getHttpServer()).patch('/api/candidate/me/profile').send({ yearsExperience: -1 }).expect(400);
    expect(candidates.updateProfile).not.toHaveBeenCalled();
  });

  it('rejects unknown profile fields', async () => {
    await request(app.getHttpServer()).patch('/api/candidate/me/profile').send({ email: 'other@example.com' }).expect(400);
    expect(candidates.updateProfile).not.toHaveBeenCalled();
  });

  it('allows an optional profile URL to be cleared', async () => {
    await request(app.getHttpServer()).patch('/api/candidate/me/profile').send({ linkedinUrl: '' }).expect(200);
    expect(candidates.updateProfile).toHaveBeenCalledWith(candidateId, expect.objectContaining({ linkedinUrl: null }));
  });
});
