import { parentPort, workerData } from 'node:worker_threads';
import { CvExtractionError, extractCvTextCore } from './cv-skill-extraction-core';

type WorkerInput = { fileName: string; buffer: Uint8Array };

const input = workerData as WorkerInput;
parentPort?.postMessage({ ready: true });
try {
  const text = extractCvTextCore(input.fileName, Buffer.from(input.buffer));
  parentPort?.postMessage({ text });
} catch (error) {
  if (error instanceof CvExtractionError) {
    parentPort?.postMessage({ error: { code: error.code, message: error.message } });
  } else {
    parentPort?.postMessage({ error: { code: 'INVALID_DOCUMENT', message: 'This CV could not be read. Upload an uncorrupted PDF or DOCX file.' } });
  }
} finally {
  parentPort?.close();
}
