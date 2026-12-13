import { ServiceUnavailableException } from '@nestjs/common';
import { CvAnalysisCoordinator } from './cv-analysis-coordinator';

describe('CvAnalysisCoordinator', () => {
  it('shares one in-flight operation for repeated requests with the same key', async () => {
    const coordinator = new CvAnalysisCoordinator(2);
    let finish!: (value: string) => void;
    const operation = jest.fn(() => new Promise<string>((resolve) => { finish = resolve; }));

    const first = coordinator.run('application-1', operation);
    const second = coordinator.run('application-1', operation);
    await Promise.resolve();

    expect(operation).toHaveBeenCalledTimes(1);
    finish('analysis');
    await expect(Promise.all([first, second])).resolves.toEqual(['analysis', 'analysis']);
  });

  it('limits concurrent work and allows a later retry after capacity is released', async () => {
    const coordinator = new CvAnalysisCoordinator(1);
    let finish!: (value: string) => void;
    const first = coordinator.run('application-1', () => new Promise<string>((resolve) => { finish = resolve; }));
    await Promise.resolve();

    expect(() => coordinator.run('application-2', async () => 'second')).toThrow(ServiceUnavailableException);
    finish('first');
    await expect(first).resolves.toBe('first');
    await expect(coordinator.run('application-2', async () => 'second')).resolves.toBe('second');
  });

  it('releases capacity and removes the application key after a failed operation', async () => {
    const coordinator = new CvAnalysisCoordinator(1);
    await expect(coordinator.run('application-1', async () => { throw new Error('worker failed'); })).rejects.toThrow('worker failed');
    await expect(coordinator.run('application-1', async () => 'retry succeeded')).resolves.toBe('retry succeeded');
  });

  it('keeps shared work alive until every duplicate request has cancelled', async () => {
    const coordinator = new CvAnalysisCoordinator(1);
    const firstClient = new AbortController();
    const secondClient = new AbortController();
    let workerSignal!: AbortSignal;
    let finish!: (value: string) => void;
    const operation = jest.fn((signal: AbortSignal) => {
      workerSignal = signal;
      return new Promise<string>((resolve) => { finish = resolve; });
    });
    const first = coordinator.run('application-1', operation, firstClient.signal);
    const second = coordinator.run('application-1', operation, secondClient.signal);
    await Promise.resolve();
    firstClient.abort();
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    expect(workerSignal.aborted).toBe(false);
    finish('shared result');
    await expect(second).resolves.toBe('shared result');
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it('aborts shared work and frees capacity when all waiting clients cancel', async () => {
    const coordinator = new CvAnalysisCoordinator(1);
    const client = new AbortController();
    let workerSignal!: AbortSignal;
    const operation = jest.fn((signal: AbortSignal) => new Promise<string>((_resolve, reject) => {
      workerSignal = signal;
      signal.addEventListener('abort', () => reject(Object.assign(new Error('cancelled'), { name: 'AbortError' })), { once: true });
    }));
    const request = coordinator.run('application-1', operation, client.signal);
    await Promise.resolve();
    client.abort();
    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
    await Promise.resolve();
    expect(workerSignal.aborted).toBe(true);
    await expect(coordinator.run('application-2', async () => 'capacity freed')).resolves.toBe('capacity freed');
  });
});
