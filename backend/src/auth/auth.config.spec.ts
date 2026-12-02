import { ConfigService } from '@nestjs/config';
import { getJwtSecret, jwtModuleOptions } from './auth.config';

describe('JWT configuration', () => {
  const config = (values: Record<string, string>) => ({ get: (key: string) => values[key] }) as ConfigService;

  it('requires a secret with at least 32 characters', () => {
    expect(() => getJwtSecret(config({ JWT_SECRET: 'too-short' }))).toThrow('at least 32 characters');
    expect(() => getJwtSecret(config({}))).toThrow('at least 32 characters');
  });

  it('rejects placeholder and low-variation secrets in production', () => {
    expect(() => getJwtSecret(config({ NODE_ENV: 'production', JWT_SECRET: 'replace-with-a-unique-random-secret-at-least-32-characters' }))).toThrow('unique random value');
    expect(() => getJwtSecret(config({ NODE_ENV: 'production', JWT_SECRET: 'a'.repeat(40) }))).toThrow('unique random value');
  });

  it('provides the approved issuer, audience and 15-minute lifetime', () => {
    const options = jwtModuleOptions(config({ JWT_SECRET: 'local-development-secret-at-least-32-characters-long' }));
    expect(options).toMatchObject({ secret: 'local-development-secret-at-least-32-characters-long', signOptions: { issuer: 'hireflow-api', audience: 'hireflow-web', expiresIn: 900 } });
  });
});
