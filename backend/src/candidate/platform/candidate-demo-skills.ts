import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { SkillCatalogItem, SkillCatalogPort } from './candidate-platform.port';

const SKILLS: SkillCatalogItem[] = [
  { id: 'a1000000-0000-4000-8000-000000000001', name: 'React', category: 'Frontend' },
  { id: 'a1000000-0000-4000-8000-000000000002', name: 'TypeScript', category: 'Frontend' },
  { id: 'a1000000-0000-4000-8000-000000000003', name: 'Accessibility', category: 'Design' },
  { id: 'a1000000-0000-4000-8000-000000000004', name: 'Figma', category: 'Design' },
  { id: 'a1000000-0000-4000-8000-000000000005', name: 'Node.js', category: 'Backend' },
  { id: 'a1000000-0000-4000-8000-000000000006', name: 'PostgreSQL', category: 'Database' },
  { id: 'a1000000-0000-4000-8000-000000000007', name: 'CSS', category: 'Frontend' },
  { id: 'a1000000-0000-4000-8000-000000000008', name: 'User research', category: 'Design' },
  { id: 'a1000000-0000-4000-8000-000000000009', name: 'REST APIs', category: 'Backend' },
  { id: 'a1000000-0000-4000-8000-000000000010', name: 'Git', category: 'Tools' },
];

@Injectable()
export class CandidateDemoSkillCatalog extends SkillCatalogPort {
  constructor(private readonly config: ConfigService) { super(); }

  private assertEnabled() {
    if (this.config.get('CANDIDATE_DEMO_ADAPTERS') !== 'true') {
      throw new ServiceUnavailableException('The shared skill catalog is waiting for the agreed platform API contract.');
    }
  }

  async listSkills() { this.assertEnabled(); return SKILLS; }
  async getSkill(skillId: string) { this.assertEnabled(); return SKILLS.find((skill) => skill.id === skillId) ?? null; }
}
