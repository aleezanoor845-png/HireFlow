import { HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';

const DEFAULT_MODEL = 'gpt-5.4-mini';
const DEFAULT_GROQ_MODEL = 'openai/gpt-oss-20b';
const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

export type AiProviderName = 'openai' | 'groq';
type FeatureFlag = 'ORCA_AI_ENABLED' | 'CV_AI_ENABLED';

@Injectable()
export class OpenAiProviderService {
  private sdkClient?: OpenAI;

  constructor(private readonly config: ConfigService) {}

  isEnabled(flag: FeatureFlag) {
    const status = this.featureStatus(flag);
    return status.featureEnabled && status.providerConfigured && status.apiKeyConfigured;
  }

  featureStatus(flag: FeatureFlag) {
    const provider = this.provider();
    return {
      featureEnabled: this.config.get<string>(flag)?.trim().toLowerCase() === 'true',
      provider: provider ?? 'unsupported',
      providerConfigured: provider !== null,
      apiKeyConfigured: Boolean(provider && this.config.get<string>(provider === 'groq' ? 'GROQ_API_KEY' : 'OPENAI_API_KEY')?.trim()),
    };
  }

  provider(): AiProviderName | null {
    const value = this.config.get<string>('AI_PROVIDER')?.trim().toLowerCase();
    if (!value || value === 'openai') return 'openai';
    return value === 'groq' ? 'groq' : null;
  }

  model() {
    return this.provider() === 'groq'
      ? this.config.get<string>('GROQ_MODEL')?.trim() || DEFAULT_GROQ_MODEL
      : this.config.get<string>('OPENAI_MODEL')?.trim() || DEFAULT_MODEL;
  }

  getClient(flag: FeatureFlag): OpenAI {
    if (!this.isEnabled(flag)) throw new ServiceUnavailableException(`${flag === 'CV_AI_ENABLED' ? 'CV analysis' : 'Orca'} is unavailable under current server settings. Contact HireFlow support.`);
    const provider = this.provider()!;
    const apiKey = this.config.get<string>(provider === 'groq' ? 'GROQ_API_KEY' : 'OPENAI_API_KEY')!.trim();
    this.sdkClient ??= new OpenAI({
      apiKey,
      ...(provider === 'groq' && { baseURL: GROQ_BASE_URL }),
      maxRetries: 0,
      timeout: 55_000,
      logLevel: 'off',
    });
    return this.sdkClient;
  }

  async createStructuredOutput(flag: FeatureFlag, options: {
    name: string;
    instructions: string;
    input: string;
    schema: unknown;
    maxOutputTokens: number;
  }, signal?: AbortSignal): Promise<string | undefined> {
    const client = this.getClient(flag);
    if (this.provider() === 'groq') {
      const response = await client.chat.completions.create({
        model: this.model(),
        messages: [
          { role: 'system', content: options.instructions },
          { role: 'user', content: options.input },
        ],
        response_format: {
          type: 'json_schema',
          json_schema: { name: options.name, strict: true, schema: options.schema as never },
        },
        max_completion_tokens: options.maxOutputTokens,
      }, { signal });
      return response.choices[0]?.message?.content ?? undefined;
    }

    const response = await client.responses.create({
      model: this.model(),
      instructions: options.instructions,
      input: options.input,
      text: { format: { type: 'json_schema', name: options.name, strict: true, schema: options.schema as never } },
      max_output_tokens: options.maxOutputTokens,
      store: false,
    }, { signal });
    if (response.status !== 'completed') throw new ServiceUnavailableException(`${flag === 'CV_AI_ENABLED' ? 'AI analysis' : 'AI request'} did not finish. Please retry.`);
    return response.output_text;
  }

  providerError(error: unknown, feature: 'CV analysis' | 'Orca' | 'Job description analysis') {
    if (error instanceof OpenAI.AuthenticationError) return new ServiceUnavailableException(`${feature} is temporarily unavailable. Please try again later or contact HireFlow support.`);
    if (error instanceof OpenAI.RateLimitError) return new HttpException(`${feature} is temporarily busy. Please try again later.`, HttpStatus.SERVICE_UNAVAILABLE);
    if (error instanceof OpenAI.APIConnectionTimeoutError || error instanceof OpenAI.APIConnectionError || (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name))) return new ServiceUnavailableException(`${feature} took too long to respond. Please retry.`);
    if (error instanceof OpenAI.APIError && (error.status === 404 || error.status === 400)) return new ServiceUnavailableException(`${feature} is temporarily unavailable. Please try again later or contact HireFlow support.`);
    return new ServiceUnavailableException(`${feature} provider is temporarily unavailable. Please try again later.`);
  }
}
