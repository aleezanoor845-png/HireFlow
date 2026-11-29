import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UpdateCandidateProfileDto } from '../dto/update-candidate-profile.dto';
import { CandidateProfile } from '../entities/candidate-profile.entity';
import { CandidateSkill } from '../entities/candidate-skill.entity';

@Injectable()
export class CandidateProfileService {
  constructor(@InjectRepository(CandidateProfile) private readonly profiles: Repository<CandidateProfile>, @InjectRepository(CandidateSkill) private readonly skills: Repository<CandidateSkill>) {}
  async getProfile(userId: string) {
    let profile = await this.profiles.findOneBy({ userId });
    if (!profile) profile = await this.profiles.save(this.profiles.create({ userId }));
    return this.withCompletion(profile);
  }
  async updateProfile(userId: string, dto: UpdateCandidateProfileDto) {
    let profile = await this.profiles.findOneBy({ userId });
    if (!profile) profile = this.profiles.create({ userId });
    Object.assign(profile, dto);
    return this.withCompletion(await this.profiles.save(profile));
  }
  async withCompletion(profile: CandidateProfile) {
    const skillCount = await this.skills.countBy({ candidateProfileId: profile.id });
    const fields = [profile.currentTitle, profile.location, profile.phoneNumber, profile.professionalSummary, profile.yearsExperience, profile.linkedinUrl, profile.portfolioUrl, skillCount > 0, profile.cvOriginalName];
    const completion = Math.round(fields.filter((v) => v !== null && v !== undefined && v !== '').length / fields.length * 100);
    return {
      id: profile.id, currentTitle: profile.currentTitle, location: profile.location, phoneNumber: profile.phoneNumber,
      professionalSummary: profile.professionalSummary, yearsExperience: profile.yearsExperience === null ? null : Number(profile.yearsExperience),
      linkedinUrl: profile.linkedinUrl, portfolioUrl: profile.portfolioUrl,
      cv: profile.cvOriginalName ? { originalName: profile.cvOriginalName, mimeType: profile.cvMimeType, sizeBytes: profile.cvSizeBytes, uploadedAt: profile.cvUploadedAt } : null,
      completion,
    };
  }
}
