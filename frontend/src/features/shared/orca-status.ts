export type OrcaStatus = {
  featureEnabled: boolean;
  provider: 'openai' | 'groq' | 'unsupported';
  providerConfigured: boolean;
  apiKeyConfigured: boolean;
};

export function orcaAvailabilityMessage(status: OrcaStatus) {
  if (!status.featureEnabled) {
    return {
      title: 'Orca is currently disabled.',
      message: `Orca is unavailable under HireFlow’s current server settings. Contact HireFlow support for assistance.${status.apiKeyConfigured ? '' : ' The server-side AI provider also needs to be configured before Orca can be enabled.'}`,
    };
  }
  if (!status.providerConfigured) {
    return {
      title: 'Orca is unavailable.',
      message: 'HireFlow’s AI provider setting is invalid. Contact HireFlow support for assistance.',
    };
  }
  if (!status.apiKeyConfigured) {
    return {
      title: 'Orca is unavailable.',
      message: 'The server-side AI provider has not been configured. Contact HireFlow support for assistance.',
    };
  }
  return null;
}
