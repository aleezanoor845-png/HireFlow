import { ConfigService } from '@nestjs/config';
import { HttpException, ServiceUnavailableException } from '@nestjs/common';
import OpenAI from 'openai';
import { OpenAiProviderService } from './openai-provider.service';

describe('OpenAiProviderService', () => {
  it('shares one lazy SDK client while feature flags remain independent', () => {
    const values: Record<string, string> = { OPENAI_API_KEY: 'unit-test-only', OPENAI_MODEL: 'gpt-test', ORCA_AI_ENABLED: 'true', CV_AI_ENABLED: 'false' };
    const provider = new OpenAiProviderService({ get: (key: string) => values[key] } as unknown as ConfigService);
    expect(provider.isEnabled('ORCA_AI_ENABLED')).toBe(true);
    expect(provider.featureStatus('ORCA_AI_ENABLED')).toEqual({ featureEnabled: true, provider: 'openai', providerConfigured: true, apiKeyConfigured: true });
    expect(provider.isEnabled('CV_AI_ENABLED')).toBe(false);
    expect(provider.model()).toBe('gpt-test');
    expect(provider.getClient('ORCA_AI_ENABLED')).toBe(provider.getClient('ORCA_AI_ENABLED'));
  });

  it('configures the shared SDK client for Groq and uses its strict structured-output API', async () => {
    const values: Record<string, string> = {
      AI_PROVIDER: 'groq', GROQ_API_KEY: 'unit-test-only', GROQ_MODEL: 'openai/gpt-oss-20b',
      ORCA_AI_ENABLED: 'true', CV_AI_ENABLED: 'true',
    };
    const provider = new OpenAiProviderService({ get: (key: string) => values[key] } as unknown as ConfigService);
    const client = provider.getClient('CV_AI_ENABLED');
    expect(client.baseURL).toBe('https://api.groq.com/openai/v1');
    expect(provider.model()).toBe('openai/gpt-oss-20b');
    const create = jest.spyOn(client.chat.completions, 'create').mockResolvedValue({
      choices: [{ message: { content: '{"ok":true}' } }],
    } as never);
    const signal = new AbortController().signal;

    await expect(provider.createStructuredOutput('CV_AI_ENABLED', {
      name: 'test_result', instructions: 'Return JSON.', input: 'source text',
      schema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'], additionalProperties: false },
      maxOutputTokens: 20,
    }, signal)).resolves.toBe('{"ok":true}');
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      model: 'openai/gpt-oss-20b',
      response_format: expect.objectContaining({ type: 'json_schema', json_schema: expect.objectContaining({ name: 'test_result', strict: true }) }),
    }), { signal });
  });

  it('marks an unsupported provider selection unavailable without exposing configuration', () => {
    const provider = new OpenAiProviderService({ get: (key: string) => key === 'AI_PROVIDER' ? 'unknown' : 'true' } as unknown as ConfigService);
    expect(provider.featureStatus('ORCA_AI_ENABLED')).toEqual({
      featureEnabled: true, provider: 'unsupported', providerConfigured: false, apiKeyConfigured: false,
    });
    expect(provider.isEnabled('ORCA_AI_ENABLED')).toBe(false);
  });

  it.each([
    [{ ORCA_AI_ENABLED: 'false', OPENAI_API_KEY: 'test' }, { featureEnabled: false, provider: 'openai', providerConfigured: true, apiKeyConfigured: true }],
    [{ ORCA_AI_ENABLED: 'true', OPENAI_API_KEY: ' ' }, { featureEnabled: true, provider: 'openai', providerConfigured: true, apiKeyConfigured: false }],
    [{ ORCA_AI_ENABLED: 'true', OPENAI_API_KEY: 'test' }, { featureEnabled: true, provider: 'openai', providerConfigured: true, apiKeyConfigured: true }],
  ])('reports safe feature and credential availability without exposing the key', (values, expected) => {
    const provider = new OpenAiProviderService({ get: (key: string) => values[key as keyof typeof values] } as unknown as ConfigService);
    expect(provider.featureStatus('ORCA_AI_ENABLED')).toEqual(expected);
    expect(provider.isEnabled('ORCA_AI_ENABLED')).toBe(expected.featureEnabled && expected.providerConfigured && expected.apiKeyConfigured);
  });

  it('maps provider authentication, quota, and timeout errors without exposing provider details', () => {
    const provider = new OpenAiProviderService({ get: () => undefined } as unknown as ConfigService);
    const authentication = new OpenAI.AuthenticationError(401, {}, 'secret response text', new Headers());
    const rateLimit = new OpenAI.RateLimitError(429, {}, 'private quota detail', new Headers());
    const timeout = new OpenAI.APIConnectionTimeoutError({});
    expect(provider.providerError(authentication, 'CV analysis')).toMatchObject({ message: expect.stringContaining('temporarily unavailable') });
    expect(provider.providerError(rateLimit, 'CV analysis')).toBeInstanceOf(HttpException);
    expect(provider.providerError(timeout, 'CV analysis')).toMatchObject({ message: expect.stringContaining('too long') });
    expect(provider.providerError(authentication, 'CV analysis').message).not.toContain('secret response text');
    expect(provider.providerError(authentication, 'CV analysis')).toBeInstanceOf(ServiceUnavailableException);
  });
});
