import assert from 'node:assert/strict';
import test from 'node:test';
import { orcaAvailabilityMessage } from './orca-status.ts';

test('reports disabled Orca without exposing configuration values', () => {
  assert.deepEqual(orcaAvailabilityMessage({ featureEnabled: false, provider: 'openai', providerConfigured: true, apiKeyConfigured: true }), {
    title: 'Orca is currently disabled.',
    message: 'Orca is unavailable under HireFlow’s current server settings. Contact HireFlow support for assistance.',
  });
});

test('explains that missing provider setup is needed before disabled Orca can be enabled', () => {
  const result = orcaAvailabilityMessage({ featureEnabled: false, provider: 'openai', providerConfigured: true, apiKeyConfigured: false });
  assert.match(result.message, /server-side AI provider also needs to be configured/);
  assert.doesNotMatch(result.message, /key|credential/i);
});

test('reports missing provider setup when Orca is enabled without credentials', () => {
  assert.deepEqual(orcaAvailabilityMessage({ featureEnabled: true, provider: 'groq', providerConfigured: true, apiKeyConfigured: false }), {
    title: 'Orca is unavailable.',
    message: 'The server-side AI provider has not been configured. Contact HireFlow support for assistance.',
  });
});

test('does not show an unavailable message when configuration is present', () => {
  assert.equal(orcaAvailabilityMessage({ featureEnabled: true, provider: 'groq', providerConfigured: true, apiKeyConfigured: true }), null);
});

test('explains invalid provider selection without exposing configuration values', () => {
  const result = orcaAvailabilityMessage({ featureEnabled: true, provider: 'unsupported', providerConfigured: false, apiKeyConfigured: false });
  assert.match(result.message, /provider setting is invalid/);
});
