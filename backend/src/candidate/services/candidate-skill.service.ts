import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CandidateProfile } from '../entities/candidate-profile.entity';
import { CandidateSkill } from '../entities/candidate-skill.entity';
import { SKILL_CATALOG, SkillCatalogPort } from '../platform/candidate-platform.port';

@Injectable()
export class CandidateSkillService {
  constructor(@InjectRepository(CandidateProfile) private readonly profiles: Repository<CandidateProfile>, @InjectRepository(CandidateSkill) private readonly skills: Repository<CandidateSkill>, @Inject(SKILL_CATALOG) private readonly catalog: SkillCatalogPort) {}
  async listCatalog() { return this.catalog.listSkills(); }
  async list(userId: string) {
    const profile = await this.profileFor(userId);
    const links = await this.skills.findBy({ candidateProfileId: profile.id });
    const catalog = await this.catalog.listSkills();
    return links.map((link) => catalog.find((skill) => skill.id === link.skillId)).filter((skill) => skill !== undefined);
  }
  async add(userId: string, skillId: string) {
    const profile = await this.profileFor(userId);
    const skill = await this.catalog.getSkill(skillId);
    if (!skill) throw new NotFoundException('Choose a skill from the available skill list.');
    if (await this.skills.exist({ where: { candidateProfileId: profile.id, skillId } })) throw new ConflictException('This skill is already in your profile.');
    await this.skills.save(this.skills.create({ candidateProfileId: profile.id, skillId }));
    return skill;
  }
  async remove(userId: string, skillId: string) {
    const profile = await this.profileFor(userId);
    const result = await this.skills.delete({ candidateProfileId: profile.id, skillId });
    if (!result.affected) throw new NotFoundException('That skill is not in your profile.');
    return { removed: true };
  }
  private async profileFor(userId: string) {
    const profile = await this.profiles.findOneBy({ userId });
    if (!profile) throw new NotFoundException('Create your candidate profile first.');
    return profile;
  }
}
