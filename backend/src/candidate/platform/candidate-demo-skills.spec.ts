import { ServiceUnavailableException } from '@nestjs/common';
import { CandidateDemoSkillCatalog } from './candidate-demo-skills';

describe('CandidateDemoSkillCatalog', () => {
  it('provides sample skills only when candidate demo adapters are enabled', async () => {
    const catalog = new CandidateDemoSkillCatalog({ get: () => 'true' } as never);
    expect((await catalog.listSkills()).length).toBeGreaterThan(0);
  });

  it('stops serving the sample catalog when demo adapters are disabled', async () => {
    const catalog = new CandidateDemoSkillCatalog({ get: () => 'false' } as never);
    await expect(catalog.listSkills()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
