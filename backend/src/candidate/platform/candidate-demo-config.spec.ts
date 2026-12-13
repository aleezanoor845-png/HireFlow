import { candidateDemoAdaptersEnabled } from './candidate-demo-config';

describe('candidateDemoAdaptersEnabled', () => {
  it('keeps demo adapters configurable in development', () => {
    expect(candidateDemoAdaptersEnabled({ get: (key) => ({ NODE_ENV: 'development', CANDIDATE_DEMO_ADAPTERS: 'true' }[key]) })).toBe(true);
    expect(candidateDemoAdaptersEnabled({ get: (key) => ({ NODE_ENV: 'development', CANDIDATE_DEMO_ADAPTERS: 'false' }[key]) })).toBe(false);
  });

  it('fails clearly when demo adapters are enabled in production', () => {
    expect(() => candidateDemoAdaptersEnabled({ get: (key) => ({ NODE_ENV: 'production', CANDIDATE_DEMO_ADAPTERS: 'true' }[key]) }))
      .toThrow('CANDIDATE_DEMO_ADAPTERS=true is not allowed when NODE_ENV=production.');
  });

  it('selects database-backed adapters when demo adapters are disabled in production', () => {
    expect(candidateDemoAdaptersEnabled({ get: (key) => ({ NODE_ENV: 'production', CANDIDATE_DEMO_ADAPTERS: 'false' }[key]) })).toBe(false);
  });
});
