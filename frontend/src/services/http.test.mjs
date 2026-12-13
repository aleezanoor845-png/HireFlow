import assert from 'node:assert/strict';
import test from 'node:test';
import { ApiTransportError, apiRequestTimeoutMs, DEFAULT_CV_ANALYSIS_TIMEOUT_MS, DEFAULT_API_TIMEOUT_MS, fetchWithTimeout, releaseFetchTimeout } from './http.ts';

async function withFetch(mock, callback) {
  const original = globalThis.fetch;
  globalThis.fetch = mock;
  try { await callback(); } finally { globalThis.fetch = original; }
}

test('request timeout is configurable and bounded', () => {
  assert.equal(apiRequestTimeoutMs(undefined), 15_000);
  assert.equal(apiRequestTimeoutMs('25000'), 25_000);
  assert.equal(apiRequestTimeoutMs('100'), 1_000);
  assert.equal(apiRequestTimeoutMs('70000'), 60_000);
  assert.equal(apiRequestTimeoutMs('invalid'), 15_000);
});

test('CV operations have a separate deadline longer than worker startup and extraction budgets', () => {
  assert.equal(DEFAULT_API_TIMEOUT_MS, 15_000);
  assert.equal(apiRequestTimeoutMs(undefined, DEFAULT_CV_ANALYSIS_TIMEOUT_MS), 55_000);
  assert.ok(DEFAULT_CV_ANALYSIS_TIMEOUT_MS > 15_000 + 5_000);
});

test('timeout aborts the request, gives a clear message, and does not retry', async () => {
  let calls = 0;
  await withFetch((_input, init) => {
    calls += 1;
    return new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }));
  }, async () => {
    await assert.rejects(fetchWithTimeout('/api/test', {}, 10), (error) => {
      assert.ok(error instanceof ApiTransportError);
      assert.equal(error.kind, 'timeout');
      assert.match(error.message, /taking too long/);
      return true;
    });
  });
  assert.equal(calls, 1);
});

test('timeout remains active while the response body is being read', async () => {
  await withFetch(async (_input, init) => {
    let body;
    const stream = new ReadableStream({ start(controller) { body = controller; } });
    init.signal.addEventListener('abort', () => body.error(new DOMException('Aborted', 'AbortError')), { once: true });
    return new Response(stream);
  }, async () => {
    const response = await fetchWithTimeout('/api/test', {}, 10);
    await assert.rejects(response.json(), (error) => {
      assert.ok(error instanceof ApiTransportError);
      assert.equal(error.kind, 'timeout');
      return true;
    });
  });
});

test('connection failures become a user-friendly unavailable error', async () => {
  await withFetch(async () => { throw new TypeError('network down'); }, async () => {
    await assert.rejects(fetchWithTimeout('/api/test', {}, 1_000), (error) => {
      assert.ok(error instanceof ApiTransportError);
      assert.equal(error.kind, 'unavailable');
      assert.match(error.message, /Could not reach HireFlow/);
      return true;
    });
  });
});

test('does not relabel a malformed API response as a connection failure', async () => {
  await withFetch(async () => new Response('{invalid json'), async () => {
    const response = await fetchWithTimeout('/api/test');
    await assert.rejects(response.json(), SyntaxError);
  });
});

test('an expected empty response can release timeout and abort-listener resources early', async () => {
  const caller = new AbortController();
  let removed = 0;
  const originalRemove = caller.signal.removeEventListener.bind(caller.signal);
  caller.signal.removeEventListener = (...args) => { removed += 1; return originalRemove(...args); };
  await withFetch(async () => new Response(null, { status: 404 }), async () => {
    const response = await fetchWithTimeout('/api/avatar', { signal: caller.signal }, 15_000);
    assert.equal(response.status, 404);
    releaseFetchTimeout(response);
  });
  assert.equal(removed, 1);
});

test('caller cancellation is preserved separately from a timeout', async () => {
  const caller = new AbortController();
  await withFetch((_input, init) => new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true })), async () => {
    const pending = fetchWithTimeout('/api/test', { signal: caller.signal }, 1_000);
    caller.abort();
    await assert.rejects(pending, (error) => {
      assert.ok(error instanceof ApiTransportError);
      assert.equal(error.kind, 'aborted');
      return true;
    });
  });
});
