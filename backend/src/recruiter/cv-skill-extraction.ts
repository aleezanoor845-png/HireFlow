import { BadRequestException, InternalServerErrorException, RequestTimeoutException } from '@nestjs/common';
import { existsSync } from 'node:fs';
import { Worker } from 'node:worker_threads';
import { join } from 'node:path';
import { CvExtractionError, extractCvTextCore, MAX_CV_ANALYSIS_BYTES } from './cv-skill-extraction-core';

export interface CvSkill { id: string; name: string; normalizedName: string }
export interface DetectedCvSkill { id: string; name: string; matchedAs: string; evidence: string }
export const CV_EXTRACTION_TIMEOUT_MS = 5_000;

type ExtractionMessage = { ready: true } | { text: string; error?: never } | { text?: never; error: { code: string; message: string } };

export function waitForExtractionWorker(worker: Worker, timeoutMs = CV_EXTRACTION_TIMEOUT_MS, startupTimeoutMs = 15_000, signal?: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let processingTimeout: NodeJS.Timeout | undefined;
    const abortError = () => { const error = new Error('The request was cancelled.'); error.name = 'AbortError'; return error; };
    const cleanup = () => {
      clearTimeout(startupTimeout);
      if (processingTimeout) clearTimeout(processingTimeout);
      signal?.removeEventListener('abort', onAbort);
    };
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback();
    };
    const timeoutWorker = (message: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      void worker.terminate().finally(() => reject(new RequestTimeoutException(
        message,
      )));
    };
    const onAbort = () => {
      if (settled) return;
      settled = true;
      cleanup();
      void worker.terminate().finally(() => reject(abortError()));
    };
    const startupTimeout = setTimeout(() => timeoutWorker(
      'CV analysis could not start in time. Please try again shortly.',
    ), startupTimeoutMs);
    startupTimeout.unref?.();
    signal?.addEventListener('abort', onAbort, { once: true });
    if (signal?.aborted) { onAbort(); return; }

    worker.on('message', (message: ExtractionMessage) => {
      if ('ready' in message && message.ready) {
        if (processingTimeout || settled) return;
        clearTimeout(startupTimeout);
        processingTimeout = setTimeout(() => timeoutWorker(
          'CV analysis exceeded its processing time limit. Try a smaller or simpler PDF/DOCX file.',
        ), timeoutMs);
        processingTimeout.unref?.();
        return;
      }
      finish(() => {
        if ('error' in message && message.error) {
          if (message.error.code === 'UNSUPPORTED_FORMAT' || message.error.code === 'INVALID_DOCUMENT' || message.error.code === 'RESOURCE_LIMIT' || message.error.code === 'UNREADABLE') {
            reject(new BadRequestException(message.error.message));
          } else {
            reject(new InternalServerErrorException('CV analysis could not be completed. Please try again.'));
          }
        } else if ('text' in message && typeof message.text === 'string') {
          resolve(message.text);
        } else {
          reject(new InternalServerErrorException('CV analysis could not be completed. Please try again.'));
        }
      });
    });
    worker.once('error', () => finish(() => reject(new InternalServerErrorException('CV analysis could not be completed. Please try again.'))));
    worker.once('exit', (code) => {
      if (code !== 0) finish(() => reject(new InternalServerErrorException('CV analysis worker stopped unexpectedly. Please try again.')));
      else if (!settled) finish(() => reject(new InternalServerErrorException('CV analysis worker returned no result. Please try again.')));
    });
  });
}

export async function extractCvText(fileName: string, buffer: Buffer, timeoutMs = CV_EXTRACTION_TIMEOUT_MS, signal?: AbortSignal): Promise<string> {
  if (buffer.length > MAX_CV_ANALYSIS_BYTES) {
    throw new BadRequestException('This CV exceeds the 5 MB analysis limit. Upload a smaller PDF or DOCX file.');
  }
  const extension = fileName.toLowerCase().split('.').pop();
  if (extension === 'doc') {
    throw new BadRequestException('Legacy DOC files are supported for download but not text extraction. Save the CV as PDF or DOCX to analyze skills.');
  }
  if (extension !== 'pdf' && extension !== 'docx') {
    throw new BadRequestException('This CV format cannot be analyzed. Upload a PDF or DOCX file.');
  }

  const compiledWorker = join(__dirname, 'cv-skill-extraction.worker.js');
  const sourceWorker = join(__dirname, 'cv-skill-extraction.worker.ts');
  const workerPath = existsSync(compiledWorker) ? compiledWorker : sourceWorker;
  const execArgv = workerPath.endsWith('.ts') ? ['-r', require.resolve('ts-node/register/transpile-only')] : undefined;
  const worker = new Worker(workerPath, {
    workerData: { fileName, buffer: Uint8Array.from(buffer) },
    ...(execArgv ? { execArgv } : {}),
  });
  return waitForExtractionWorker(worker, timeoutMs, 15_000, signal);
}

const normalizeSkill = (value: string) => value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim().replace(/\s+/g, ' ');
const skillAliases: Record<string, string[]> = {
  javascript: ['javascript', 'js', 'ecmascript'],
  typescript: ['typescript', 'ts'],
  'node js': ['node js', 'nodejs'],
  react: ['react', 'react js', 'reactjs'],
  'microsoft excel': ['microsoft excel', 'ms excel', 'excel'],
  postgresql: ['postgresql', 'postgres'],
  mysql: ['mysql'],
  'rest apis': ['rest api', 'rest apis', 'restful api', 'restful apis'],
  'user research': ['user research', 'ux research'],
};

export function normalizeSkillName(value: string) {
  const normalized = normalizeSkill(value);
  const canonical = new Map<string, string>();
  for (const [name, aliases] of Object.entries(skillAliases)) {
    canonical.set(normalizeSkill(name), name);
    for (const alias of aliases) canonical.set(normalizeSkill(alias), name);
  }
  return canonical.get(normalized) ?? normalized;
}

export function skillNameSupportedByEvidence(name: string, evidence: string) {
  const canonical = normalizeSkillName(name);
  const terms = skillAliases[canonical] ?? [name];
  return terms.some((term) => skillPattern(term).test(evidence));
}

function skillPattern(value: string) {
  const parts = normalizeSkill(value).split(' ').filter(Boolean).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`(?<![\\p{L}\\p{N}])${parts.join('[^\\p{L}\\p{N}]+')}(?![\\p{L}\\p{N}])`, 'iu');
}

export function extractKnownSkillsWithEvidence(text: string, skills: CvSkill[]): DetectedCvSkill[] {
  const canonicalFor = new Map<string, string>();
  for (const [canonical, aliases] of Object.entries(skillAliases)) {
    for (const alias of aliases) canonicalFor.set(normalizeSkill(alias), canonical);
  }
  const grouped = new Map<string, CvSkill[]>();
  for (const skill of skills) {
    const normalizedName = normalizeSkill(skill.normalizedName || skill.name);
    const group = canonicalFor.get(normalizedName) ?? normalizedName;
    grouped.set(group, [...(grouped.get(group) ?? []), skill]);
  }
  const detected: DetectedCvSkill[] = [];
  for (const [group, entries] of grouped) {
    const canonicalEntry = entries.find((entry) => normalizeSkill(entry.normalizedName || entry.name) === group) ?? entries[0];
    const terms = skillAliases[group] ?? [canonicalEntry.name, canonicalEntry.normalizedName];
    let found: { term: string; match: RegExpExecArray } | undefined;
    for (const term of terms) {
      const match = skillPattern(term).exec(text);
      if (match) { found = { term, match }; break; }
    }
    if (!found) continue;
    const start = Math.max(0, found.match.index - 55);
    const end = Math.min(text.length, found.match.index + found.match[0].length + 70);
    const prefix = start > 0 ? '…' : '';
    const suffix = end < text.length ? '…' : '';
    detected.push({
      id: canonicalEntry.id,
      name: canonicalEntry.name,
      matchedAs: found.term,
      evidence: `${prefix}${text.slice(start, end).trim()}${suffix}`,
    });
  }
  return detected.sort((first, second) => first.name.localeCompare(second.name));
}

export function extractKnownSkills(text: string, skills: CvSkill[]) {
  return extractKnownSkillsWithEvidence(text, skills).map(({ id, name }) => ({ id, name }));
}

export { CvExtractionError, extractCvTextCore };
