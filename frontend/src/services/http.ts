export const DEFAULT_API_TIMEOUT_MS = 15_000;
export const DEFAULT_CV_ANALYSIS_TIMEOUT_MS = 55_000;
export const MIN_API_TIMEOUT_MS = 1_000;
export const MAX_API_TIMEOUT_MS = 60_000;

export type ApiTransportErrorKind = 'timeout' | 'unavailable' | 'aborted';

export class ApiTransportError extends Error {
  readonly kind: ApiTransportErrorKind;

  constructor(kind: ApiTransportErrorKind, message: string) {
    super(message);
    this.name = 'ApiTransportError';
    this.kind = kind;
  }
}

export function apiRequestTimeoutMs(value?: string, fallback = DEFAULT_API_TIMEOUT_MS): number {
  const configured = Number(value);
  if (!value?.trim() || !Number.isFinite(configured)) return fallback;
  return Math.max(MIN_API_TIMEOUT_MS, Math.min(MAX_API_TIMEOUT_MS, Math.round(configured)));
}

export function isApiRequestAborted(error: unknown): boolean {
  return error instanceof ApiTransportError && error.kind === 'aborted';
}

const responseReleases = new WeakMap<Response, () => void>();

export function releaseFetchTimeout(response: Response): void {
  responseReleases.get(response)?.();
  responseReleases.delete(response);
}

export async function fetchWithTimeout(
  input: RequestInfo | URL,
  init: RequestInit = {},
  timeoutMs = DEFAULT_API_TIMEOUT_MS,
): Promise<Response> {
  if (init.signal?.aborted) throw new ApiTransportError('aborted', 'Request cancelled.');

  const controller = new AbortController();
  let timedOut = false;
  const externalSignal = init.signal;
  const abortFromCaller = () => controller.abort(externalSignal?.reason);
  externalSignal?.addEventListener('abort', abortFromCaller, { once: true });

  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, Math.max(1, timeoutMs));

  const release = () => {
    clearTimeout(timeout);
    externalSignal?.removeEventListener('abort', abortFromCaller);
  };
  const mapTransportError = (): never => {
    if (timedOut) {
      throw new ApiTransportError('timeout', 'HireFlow is taking too long to respond. Please try again.');
    }
    if (externalSignal?.aborted) throw new ApiTransportError('aborted', 'Request cancelled.');
    throw new ApiTransportError('unavailable', 'Could not reach HireFlow. Check the connection and try again.');
  };

  try {
    const response = await fetch(input, { ...init, signal: controller.signal });
    responseReleases.set(response, release);
    for (const method of ['arrayBuffer', 'blob', 'formData', 'json', 'text'] as const) {
      const readBody = response[method].bind(response);
      Object.defineProperty(response, method, {
        configurable: true,
        value: async () => {
          try {
            return await readBody();
          } catch (error) {
            if (timedOut || externalSignal?.aborted) mapTransportError();
            throw error;
          } finally {
            releaseFetchTimeout(response);
          }
        },
      });
    }
    return response;
  } catch {
    release();
    return mapTransportError();
  }
}
