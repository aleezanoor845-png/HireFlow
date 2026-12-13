import { BadRequestException } from '@nestjs/common';
import { deflateSync } from 'node:zlib';
import { Worker } from 'node:worker_threads';
import { extractCvText, extractKnownSkills, extractKnownSkillsWithEvidence, waitForExtractionWorker } from './cv-skill-extraction';
import { CvExtractionError, extractCvTextCore, MAX_CV_ANALYSIS_BYTES, MAX_STREAM_DECOMPRESSED_BYTES } from './cv-skill-extraction-core';

describe('CV skill extraction', () => {
  const catalog = [
    { id: 'js', name: 'JavaScript', normalizedName: 'javascript' },
    { id: 'ts', name: 'TypeScript', normalizedName: 'typescript' },
    { id: 'node', name: 'Node.js', normalizedName: 'node.js' },
    { id: 'react', name: 'React', normalizedName: 'react' },
  ];

  it('matches catalog skills and aliases once without matching substrings inside other words', () => {
    expect(extractKnownSkills('Built React interfaces with JS and NodeJS. React was used daily.', catalog))
      .toEqual([{ id: 'js', name: 'JavaScript' }, { id: 'node', name: 'Node.js' }, { id: 'react', name: 'React' }]);
    expect(extractKnownSkills('The candidate has experience with rejection handling.', catalog)).toEqual([]);
  });

  it('extracts readable text from a basic text PDF in a worker', async () => {
    const pdf = Buffer.from('%PDF-1.4\n<<>>\nstream\n(React and TypeScript engineering experience.) Tj\nendstream\n%%EOF');
    await expect(extractCvText('resume.pdf', pdf)).resolves.toBe('React and TypeScript engineering experience.');
  });

  it('explains unsupported and unreadable CV formats', async () => {
    await expect(extractCvText('resume.doc', Buffer.from('legacy'))).rejects.toBeInstanceOf(BadRequestException);
    await expect(extractCvText('resume.pdf', Buffer.from('%PDF-1.4\n(no readable body)'))).rejects.toThrow('No readable text was found');
  }, 15_000);

  it('normalizes case and punctuation, resolves canonical aliases, and returns a reviewable text excerpt', () => {
    const expandedCatalog = [
      ...catalog,
      { id: 'python', name: 'Python', normalizedName: 'python' },
      { id: 'excel', name: 'Microsoft Excel', normalizedName: 'microsoft excel' },
      { id: 'postgres', name: 'PostgreSQL', normalizedName: 'postgresql' },
    ];
    const detected = extractKnownSkillsWithEvidence('Experience: PYTHON, React.js, MS Excel, PostgreSQL, javascript and JS.', expandedCatalog);
    expect(detected.map(({ name }) => name)).toEqual(['JavaScript', 'Microsoft Excel', 'PostgreSQL', 'Python', 'React']);
    expect(detected.find((skill) => skill.name === 'JavaScript')?.matchedAs).toBe('javascript');
    expect(detected.find((skill) => skill.name === 'Microsoft Excel')?.matchedAs).toBe('ms excel');
    expect(detected.find((skill) => skill.name === 'React')?.evidence).toContain('React.js');
    expect(extractKnownSkills('Available for roles involving pyxxthon.', expandedCatalog)).toEqual([]);
  });

  it('uses whole-token boundaries and deduplicates alias records by canonical skill', () => {
    const duplicateCatalog = [
      ...catalog,
      { id: 'reactjs-alias', name: 'ReactJS', normalizedName: 'reactjs' },
      { id: 'js-alias', name: 'JS', normalizedName: 'js' },
    ];
    expect(extractKnownSkills('I used ReactJS and JS in projects.', duplicateCatalog)).toEqual([
      { id: 'js', name: 'JavaScript' }, { id: 'react', name: 'React' },
    ]);
    expect(extractKnownSkills('The identifier "abjscd" contains those letters but not the skill.', catalog)).toEqual([]);
  });

  it('rejects input files larger than the 5 MB extraction limit', () => {
    expect(() => extractCvTextCore('resume.pdf', Buffer.alloc(MAX_CV_ANALYSIS_BYTES + 1)))
      .toThrow('This CV exceeds the 5 MB analysis limit.');
  });

  it('enforces the aggregate decompressed-content budget across PDF streams', () => {
    const output = Buffer.alloc(MAX_STREAM_DECOMPRESSED_BYTES, 0x41);
    const chunks: Buffer[] = [Buffer.from('%PDF-1.4\n')];
    for (let index = 0; index < 5; index += 1) {
      chunks.push(Buffer.from('<< /Filter /FlateDecode >>\nstream\n'), deflateSync(output), Buffer.from('\nendstream\n'));
    }
    expect(() => extractCvTextCore('resume.pdf', Buffer.concat(chunks)))
      .toThrow('CV exceeds the safe text extraction limits.');
  });

  it('returns predictable errors for corrupt and unreadable PDFs', () => {
    expect(() => extractCvTextCore('resume.pdf', Buffer.from('not a PDF'))).toThrow('This file is not a valid PDF.');
    const corrupt = Buffer.from('%PDF-1.4\n<< /Filter /FlateDecode >>\nstream\nbad\nendstream');
    expect(() => extractCvTextCore('resume.pdf', corrupt)).toThrow('This CV could not be read.');
    expect(() => extractCvTextCore('resume.pdf', Buffer.from('%PDF-1.4\n'))).toThrow('No readable text was found.');
  });

  it('terminates CPU-bound extraction work when the worker deadline expires', async () => {
    const worker = new Worker("const { parentPort } = require('node:worker_threads'); parentPort.postMessage({ ready: true }); while (true) {}", { eval: true });
    await expect(waitForExtractionWorker(worker, 25)).rejects.toThrow('processing time limit');
    expect(worker.threadId).toBe(-1);
  });

  it('terminates a worker that never completes startup', async () => {
    const worker = new Worker('setTimeout(() => {}, 60_000)', { eval: true });
    await expect(waitForExtractionWorker(worker, 25, 25)).rejects.toThrow('could not start in time');
    expect(worker.threadId).toBe(-1);
  });

  it('terminates extraction when every request sharing the operation cancels', async () => {
    const controller = new AbortController();
    const worker = new Worker("const { parentPort } = require('node:worker_threads'); parentPort.postMessage({ ready: true }); while (true) {}", { eval: true });
    const result = waitForExtractionWorker(worker, 5_000, 1_000, controller.signal);
    await new Promise((resolve) => setTimeout(resolve, 25));
    controller.abort();
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(worker.threadId).toBe(-1);
  });
});
