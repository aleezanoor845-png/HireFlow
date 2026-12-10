import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UpdateCandidateProfileDto } from '../dto/update-candidate-profile.dto';
import { CandidateProfile } from '../entities/candidate-profile.entity';
import { CandidateSkill } from '../entities/candidate-skill.entity';
import { isMeaningfulProfileText, isValidCandidatePhone, isValidProfileUrl } from '../validation/candidate-profile-validation';

@Injectable()
export class CandidateProfileService {
  constructor(@InjectRepository(CandidateProfile) private readonly profiles: Repository<CandidateProfile>, @InjectRepository(CandidateSkill) private readonly skills: Repository<CandidateSkill>) {}
  async getProfile(userId: string) {
    let profile = await this.profiles.findOneBy({ userId });
    if (!profile) profile = await this.profiles.save(this.profiles.create({ userId }));
    return this.withCompletion(profile);
  }
  async updateProfile(userId: string, dto: UpdateCandidateProfileDto) {
    const storedProfile = await this.profiles.findOneBy({ userId });
    // Work on a repository-created copy so validation failures cannot mutate the
    // entity instance that was loaded for this request.
    const profile = this.profiles.create(storedProfile ?? { userId });
    Object.assign(profile, dto);
    if (!isMeaningfulProfileText(profile.currentTitle, 'title')
      || !isMeaningfulProfileText(profile.location, 'location')
      || !isMeaningfulProfileText(profile.professionalSummary, 'summary')) {
      throw new BadRequestException('A meaningful current title, location, and professional summary are required to save your profile.');
    }
    return this.withCompletion(await this.profiles.save(profile));
  }
  async withCompletion(profile: CandidateProfile) {
    const skillCount = await this.skills.countBy({ candidateProfileId: profile.id });
    const completionMilestones = [
      { key: 'title', label: 'Professional title', target: 'candidate-title', complete: isMeaningfulProfileText(profile.currentTitle, 'title') },
      { key: 'location', label: 'Location', target: 'candidate-location', complete: isMeaningfulProfileText(profile.location, 'location') },
      { key: 'phone', label: 'Phone number', target: 'candidate-phone', complete: Boolean(profile.phoneNumber && isValidCandidatePhone(profile.phoneNumber)) },
      { key: 'summary', label: 'Professional summary', target: 'candidate-summary', complete: isMeaningfulProfileText(profile.professionalSummary, 'summary') },
      { key: 'experience', label: 'Experience', target: 'candidate-experience', complete: profile.yearsExperience !== null && profile.yearsExperience !== undefined && Number.isFinite(Number(profile.yearsExperience)) && Number(profile.yearsExperience) >= 0 && Number(profile.yearsExperience) <= 60 },
      { key: 'linkedin', label: 'LinkedIn', target: 'candidate-linkedin', complete: Boolean(profile.linkedinUrl && isValidProfileUrl(profile.linkedinUrl, true)) },
      { key: 'portfolio', label: 'Portfolio', target: 'candidate-portfolio', complete: Boolean(profile.portfolioUrl && isValidProfileUrl(profile.portfolioUrl)) },
      { key: 'skills', label: 'Skills', target: 'candidate-skills', complete: skillCount > 0 },
      { key: 'cv', label: 'CV', target: 'candidate-cv', complete: Boolean(profile.cvOriginalName && profile.cvMimeType && profile.cvSizeBytes && profile.cvUploadedAt) },
    ];
    const completion = Math.round(completionMilestones.filter(({ complete }) => complete).length / completionMilestones.length * 100);
    return {
      id: profile.id, currentTitle: profile.currentTitle, location: profile.location, phoneNumber: profile.phoneNumber,
      professionalSummary: profile.professionalSummary, yearsExperience: profile.yearsExperience === null ? null : Number(profile.yearsExperience),
      linkedinUrl: profile.linkedinUrl, portfolioUrl: profile.portfolioUrl,
      cv: profile.cvOriginalName ? { originalName: profile.cvOriginalName, mimeType: profile.cvMimeType, sizeBytes: profile.cvSizeBytes, uploadedAt: profile.cvUploadedAt } : null,
      completion, completionMilestones,
    };
  }
}
