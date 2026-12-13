import { BadRequestException, RequestTimeoutException } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { DocxPackageError } from './docx-package';

const STARTUP_TIMEOUT_MS = 15_000;
const PROCESSING_TIMEOUT_MS = 5_000;

export function validateDocxPackageInWorker(buffer: Buffer): Promise<void> {
  const compiledWorker = join(__dirname, 'docx-package.worker.js');
  const workerPath = existsSync(compiledWorker) ? compiledWorker : join(__dirname, 'docx-package.worker.ts');
  const execArgv = workerPath.endsWith('.ts') ? ['-r', require.resolve('ts-node/register/transpile-only')] : undefined;
  const worker = new Worker(workerPath, {
    workerData: Uint8Array.from(buffer),
    ...(execArgv ? { execArgv } : {}),
  });

  return new Promise((resolve, reject) => {
    let settled = false;
    let processingTimer: NodeJS.Timeout | undefined;
    const cleanup = () => {
      clearTimeout(startupTimer);
      if (processingTimer) clearTimeout(processingTimer);
    };
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (error) reject(error);
      else resolve();
    };
    const terminateForTimeout = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      void worker.terminate().finally(() => reject(new RequestTimeoutException(message)));
    };
    const startupTimer = setTimeout(() => terminateForTimeout('Word document validation could not start in time. Please try again.'), STARTUP_TIMEOUT_MS);

    worker.on('message', (message: { ready?: boolean; valid?: boolean; error?: string }) => {
      if (message.ready) {
        if (!processingTimer && !settled) {
          clearTimeout(startupTimer);
          processingTimer = setTimeout(() => terminateForTimeout('Word document validation exceeded its processing time limit. Please try a simpler DOCX file.'), PROCESSING_TIMEOUT_MS);
        }
      } else if (message.valid) finish();
      else finish(new BadRequestException(message.error || new DocxPackageError('This ZIP file is not a valid Word document.').message));
    });
    worker.once('error', () => finish(new BadRequestException('This Word document could not be validated. Save it as a valid DOCX file.')));
    worker.once('exit', (code) => {
      if (!settled) finish(code === 0 ? new BadRequestException('This Word document could not be validated.') : new BadRequestException('This Word document could not be validated. Save it as a valid DOCX file.'));
    });
  });
}
