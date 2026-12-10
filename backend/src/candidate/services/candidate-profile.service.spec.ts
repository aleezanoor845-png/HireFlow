import { BadRequestException } from '@nestjs/common';
import { CandidateProfileService } from './candidate-profile.service';

describe('CandidateProfileService', () => {
  function buildService(profile: Record<string, unknown>, skillCount = 0) {
    const profiles = {
      findOneBy: jest.fn().mockResolvedValue(profile),
      create: jest.fn((value) => ({ ...value })),
      save: jest.fn(async (value) => value),
    };
    const skills = { countBy: jest.fn().mockResolvedValue(skillCount) };
    return { service: new CandidateProfileService(profiles as never, skills as never), profiles, skills };
  }

  it('uses the same individual valid data points to calculate completion and milestone states', async () => {
    const skills = { countBy: jest.fn().mockResolvedValue(1) };
    const service = new CandidateProfileService({} as never, skills as never);
    const result = await service.withCompletion({
      id: 'profile-1', userId: 'candidate-1', currentTitle: 'Software Engineer', location: 'New York, USA',
      phoneNumber: null, professionalSummary: 'Software engineer building reliable web applications and APIs.',
      yearsExperience: 2, linkedinUrl: 'https://linkedin.com/in/example', portfolioUrl: null,
      cvOriginalName: 'resume.pdf', cvMimeType: 'application/pdf', cvSizeBytes: 1200, cvUploadedAt: new Date(),
    } as never);

    expect(result.completionMilestones).toHaveLength(9);
    expect(result.completion).toBe(Math.round(result.completionMilestones.filter((item) => item.complete).length / 9 * 100));
    expect(result.completionMilestones.find((item) => item.key === 'phone')?.complete).toBe(false);
    expect(result.completionMilestones.find((item) => item.key === 'portfolio')?.complete).toBe(false);
  });

  it('rejects a malformed partial update without saving over previously stored values', async () => {
    const stored = { id: 'profile-1', userId: 'candidate-1', currentTitle: 'Software Engineer', location: 'London, UK', professionalSummary: 'Engineer delivering accessible software products.' };
    const { service, profiles } = buildService(stored);

    await expect(service.updateProfile('candidate-1', { currentTitle: '@@@@@@' } as never)).rejects.toBeInstanceOf(BadRequestException);
    expect(profiles.save).not.toHaveBeenCalled();
    expect(stored.currentTitle).toBe('Software Engineer');
  });
});
