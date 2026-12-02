import { ConfigService } from '@nestjs/config';
import { AUTH_TOKEN_AUDIENCE, AUTH_TOKEN_ISSUER, AUTH_TOKEN_LIFETIME_SECONDS } from './auth.constants';

export function getJwtSecret(config: ConfigService): string {
  const secret = config.get<string>('JWT_SECRET');
  if (!secret || secret.trim().length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }
  if (config.get<string>('NODE_ENV') === 'production'
    && (/replace|example|change.?me|your.?secret|password/i.test(secret) || new Set(secret).size < 16)) {
    throw new Error('Production JWT_SECRET must be a unique random value, not a placeholder or low-variation string.');
  }
  return secret;
}

export function jwtModuleOptions(config: ConfigService) {
  return {
    secret: getJwtSecret(config),
    signOptions: {
      issuer: AUTH_TOKEN_ISSUER,
      audience: AUTH_TOKEN_AUDIENCE,
      expiresIn: AUTH_TOKEN_LIFETIME_SECONDS,
      algorithm: 'HS256' as const,
    },
  };
}
