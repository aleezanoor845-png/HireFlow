import { parentPort, workerData } from 'node:worker_threads';
import { DocxPackageError, validateDocxPackageCore } from './docx-package';

parentPort?.postMessage({ ready: true });
try {
  validateDocxPackageCore(Buffer.from(workerData as Uint8Array));
  parentPort?.postMessage({ valid: true });
} catch (error) {
  parentPort?.postMessage({ error: error instanceof DocxPackageError ? error.message : 'This Word document could not be validated. Save it as a valid DOCX file.' });
} finally {
  parentPort?.close();
}
