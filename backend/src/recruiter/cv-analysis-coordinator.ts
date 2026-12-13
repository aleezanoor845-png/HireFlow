import { ServiceUnavailableException } from '@nestjs/common';

interface CoordinatedOperation<T> {
  controller: AbortController;
  promise: Promise<T>;
  subscribers: number;
  settled: boolean;
}

function abortError() {
  const error = new Error('The request was cancelled.');
  error.name = 'AbortError';
  return error;
}

export class CvAnalysisCoordinator {
  private readonly inFlight = new Map<string, CoordinatedOperation<unknown>>();
  private activeCount = 0;

  constructor(private readonly maxConcurrent = 2) {}

  run<T>(key: string, operation: (signal: AbortSignal) => Promise<T>, signal?: AbortSignal): Promise<T> {
    if (signal?.aborted) return Promise.reject(abortError());
    let entry = this.inFlight.get(key) as CoordinatedOperation<T> | undefined;
    if (entry?.controller.signal.aborted && !entry.settled) {
      throw new ServiceUnavailableException('The previous CV analysis is stopping. Wait a moment, then retry.');
    }
    if (!entry) {
      if (this.activeCount >= this.maxConcurrent) {
        throw new ServiceUnavailableException('CV analysis is busy. Wait a moment, then try again.');
      }
      const controller = new AbortController();
      const task = Promise.resolve().then(() => operation(controller.signal));
      entry = { controller, promise: task, subscribers: 0, settled: false };
      this.inFlight.set(key, entry as CoordinatedOperation<unknown>);
      this.activeCount += 1;
      void task.finally(() => {
        entry!.settled = true;
        this.activeCount -= 1;
        if (this.inFlight.get(key) === entry) this.inFlight.delete(key);
      }).catch(() => undefined);
    }
    return this.subscribe(entry, signal);
  }

  private subscribe<T>(entry: CoordinatedOperation<T>, signal?: AbortSignal): Promise<T> {
    entry.subscribers += 1;
    return new Promise<T>((resolve, reject) => {
      let complete = false;
      const cleanup = () => {
        if (complete) return false;
        complete = true;
        signal?.removeEventListener('abort', onAbort);
        entry.subscribers -= 1;
        return true;
      };
      const onAbort = () => {
        if (!cleanup()) return;
        if (!entry.settled && entry.subscribers === 0) entry.controller.abort();
        reject(abortError());
      };
      signal?.addEventListener('abort', onAbort, { once: true });
      if (signal?.aborted) { onAbort(); return; }
      entry.promise.then((value) => {
        if (cleanup()) resolve(value);
      }, (error) => {
        if (cleanup()) reject(error);
      });
    });
  }
}
