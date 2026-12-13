export interface CandidateDemoConfigReader {
  get(key: string): string | undefined;
}

export function candidateDemoAdaptersEnabled(config: CandidateDemoConfigReader): boolean {
  const enabled = config.get('CANDIDATE_DEMO_ADAPTERS') === 'true';
  if (enabled && config.get('NODE_ENV') === 'production') {
    throw new Error('CANDIDATE_DEMO_ADAPTERS=true is not allowed when NODE_ENV=production.');
  }
  return enabled;
}
