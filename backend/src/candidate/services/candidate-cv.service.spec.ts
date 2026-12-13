import { BadRequestException, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CandidateCvService, validateCvUpload } from './candidate-cv.service';

describe('validateCvUpload', () => {
  const maxBytes = 5 * 1024 * 1024;

  function docxPackage() {
    const entries = [
      ['[Content_Types].xml', '<Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
      ['word/document.xml', '<w:document xmlns:w="urn:word"><w:body/></w:document>'],
    ].map(([name, value]) => ({ name: Buffer.from(name), data: Buffer.from(value) }));
    const locals: Buffer[] = [];
    const centrals: Buffer[] = [];
    let localOffset = 0;
    for (const entry of entries) {
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt32LE(entry.data.length, 18);
      local.writeUInt32LE(entry.data.length, 22); local.writeUInt16LE(entry.name.length, 26);
      locals.push(local, entry.name, entry.data);
      const central = Buffer.alloc(46);
      central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
      central.writeUInt32LE(entry.data.length, 20); central.writeUInt32LE(entry.data.length, 24);
      central.writeUInt16LE(entry.name.length, 28); central.writeUInt32LE(localOffset, 42);
      centrals.push(central, entry.name);
      localOffset += local.length + entry.name.length + entry.data.length;
    }
    const directory = Buffer.concat(centrals);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
    end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(localOffset, 16);
    return Buffer.concat([...locals, directory, end]);
  }

  it('accepts a PDF with a matching extension, MIME type, and signature', async () => {
    await expect(validateCvUpload({ originalname: 'resume.pdf', mimetype: 'application/pdf', size: 5, buffer: Buffer.from('%PDF-1.7') } as Express.Multer.File, maxBytes)).resolves.toBe('.pdf');
  });

  it.each([
    ['resume.mp4', 'video/mp4', Buffer.from('ftyp'), /Video files are not supported/],
    ['photo.png', 'image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47]), /Image files are not supported/],
    ['archive.zip', 'application/zip', Buffer.from([0x50, 0x4b, 0x03, 0x04]), /ZIP files are not supported/],
    ['program.exe', 'application/octet-stream', Buffer.from('MZ'), /file type is not supported/],
  ] as const)('explains why %s cannot be uploaded', async (name, mimetype, buffer, message) => {
    await expect(validateCvUpload({ originalname: name, mimetype, size: buffer.length, buffer } as Express.Multer.File, maxBytes)).rejects.toThrow(message);
  });

  it('rejects a mismatched extension and content signature', async () => {
    await expect(validateCvUpload({ originalname: 'resume.pdf', mimetype: 'application/pdf', size: 5, buffer: Buffer.from('not a pdf') } as Express.Multer.File, maxBytes)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects oversized uploads', async () => {
    await expect(validateCvUpload({ originalname: 'resume.pdf', mimetype: 'application/pdf', size: maxBytes + 1, buffer: Buffer.from('%PDF-1.7') } as Express.Multer.File, maxBytes)).rejects.toThrow(/maximum file size of 5 MB/);
  });

  it('rejects unsupported file types', async () => {
    await expect(validateCvUpload({ originalname: 'resume.exe', mimetype: 'application/octet-stream', size: 3, buffer: Buffer.from('MZ!') } as Express.Multer.File, maxBytes)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepts a DOCX with the expected Word package entries and XML content', async () => {
    const buffer = docxPackage();
    await expect(validateCvUpload({ originalname: 'resume.docx', mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', size: buffer.length, buffer } as Express.Multer.File, maxBytes)).resolves.toBe('.docx');
  });

  it('rejects a renamed ZIP that is not a DOCX package', async () => {
    const buffer = Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.from('this is not a Word document')]);
    await expect(validateCvUpload({ originalname: 'resume.docx', mimetype: 'application/zip', size: buffer.length, buffer } as Express.Multer.File, maxBytes)).rejects.toThrow(/not a valid Word document/);
  });
});

describe('CandidateCvService', () => {
  it('replaces a CV only after the new document is validated and saved', async () => {
    const userId = randomUUID();
    const directory = join(process.cwd(), `.cv-replace-test-${randomUUID()}`);
    await mkdir(directory);
    const oldPath = join(directory, 'old.pdf');
    await writeFile(oldPath, '%PDF-old');
    const profile = { userId, cvStorageKey: 'old.pdf', cvOriginalName: 'old.pdf', cvMimeType: 'application/pdf', cvSizeBytes: 8, cvUploadedAt: new Date() };
    const query = { addSelect: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(profile) };
    const profiles = { createQueryBuilder: jest.fn(() => query), create: jest.fn((value) => ({ ...value })), save: jest.fn(async (value) => value) };
    const service = new CandidateCvService(profiles as never, { get: (key: string) => key === 'CANDIDATE_CV_STORAGE_DIR' ? directory : undefined } as never);
    const buffer = Buffer.from('%PDF-1.7\n%%EOF');
    try {
      const saved = await service.upload(userId, { originalname: 'new.pdf', mimetype: 'application/pdf', size: buffer.length, buffer } as Express.Multer.File);
      expect(saved.originalName).toBe('new.pdf');
      expect(profile.cvOriginalName).toBe('new.pdf');
      expect(profile.cvStorageKey).not.toBe('old.pdf');
      expect(existsSync(oldPath)).toBe(false);
      expect(existsSync(join(directory, profile.cvStorageKey))).toBe(true);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('keeps the existing file when replacement metadata cannot be saved', async () => {
    const userId = randomUUID();
    const directory = join(process.cwd(), `.cv-replace-test-${randomUUID()}`);
    await mkdir(directory);
    const oldPath = join(directory, 'old.pdf');
    await writeFile(oldPath, '%PDF-old');
    const profile = { userId, cvStorageKey: 'old.pdf', cvOriginalName: 'old.pdf', cvMimeType: 'application/pdf', cvSizeBytes: 8, cvUploadedAt: new Date() };
    const query = { addSelect: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(profile) };
    const profiles = { createQueryBuilder: jest.fn(() => query), create: jest.fn((value) => ({ ...value })), save: jest.fn().mockRejectedValue(new Error('database unavailable')) };
    const service = new CandidateCvService(profiles as never, { get: (key: string) => key === 'CANDIDATE_CV_STORAGE_DIR' ? directory : undefined } as never);
    const buffer = Buffer.from('%PDF-1.7\n%%EOF');
    try {
      await expect(service.upload(userId, { originalname: 'new.pdf', mimetype: 'application/pdf', size: buffer.length, buffer } as Express.Multer.File)).rejects.toThrow('database unavailable');
      expect(existsSync(oldPath)).toBe(true);
      expect(await readdir(directory)).toEqual(['old.pdf']);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('looks up a CV only by the authenticated candidate user id', async () => {
    const query = {
      addSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(null),
    };
    const profiles = { createQueryBuilder: jest.fn(() => query) };
    const service = new CandidateCvService(profiles as never, { get: () => './private/cvs' } as never);
    const candidateId = '3f11df2a-1a30-4d87-8b44-451f8d066001';

    await expect(service.download(candidateId)).rejects.toBeInstanceOf(NotFoundException);
    expect(query.where).toHaveBeenCalledWith('profile.userId = :userId', { userId: candidateId });
  });

  it('removes the authenticated candidate CV and clears its metadata', async () => {
    const candidateId = randomUUID();
    const directory = join(process.cwd(), `.cv-remove-test-${randomUUID()}`);
    await mkdir(directory);
    const filePath = join(directory, 'candidate.pdf');
    await writeFile(filePath, '%PDF-test');
    const profile = { cvStorageKey: 'candidate.pdf', cvOriginalName: 'candidate.pdf', cvMimeType: 'application/pdf', cvSizeBytes: 9, cvUploadedAt: new Date() };
    const query = { addSelect: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(profile) };
    const profiles = { createQueryBuilder: jest.fn(() => query), save: jest.fn(async (value) => value) };
    const service = new CandidateCvService(profiles as never, { get: () => directory } as never);
    try {
      await expect(service.remove(candidateId)).resolves.toEqual({ removed: true });
      expect(query.where).toHaveBeenCalledWith('profile.userId = :userId', { userId: candidateId });
      expect(profiles.save).toHaveBeenCalledWith(expect.objectContaining({ cvStorageKey: null, cvOriginalName: null, cvMimeType: null, cvSizeBytes: null, cvUploadedAt: null }));
      expect(existsSync(filePath)).toBe(false);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it('restores the saved CV file when metadata removal fails', async () => {
    const directory = join(process.cwd(), `.cv-remove-test-${randomUUID()}`);
    await mkdir(directory);
    const filePath = join(directory, 'candidate.pdf');
    await writeFile(filePath, '%PDF-test');
    const profile = { cvStorageKey: 'candidate.pdf', cvOriginalName: 'candidate.pdf', cvMimeType: 'application/pdf', cvSizeBytes: 9, cvUploadedAt: new Date() };
    const query = { addSelect: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), getOne: jest.fn().mockResolvedValue(profile) };
    const profiles = { createQueryBuilder: jest.fn(() => query), save: jest.fn().mockRejectedValue(new Error('database unavailable')) };
    const service = new CandidateCvService(profiles as never, { get: () => directory } as never);
    try {
      await expect(service.remove(randomUUID())).rejects.toThrow('database unavailable');
      expect(existsSync(filePath)).toBe(true);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
