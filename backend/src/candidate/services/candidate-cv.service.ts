import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { Repository } from 'typeorm';
import { CandidateProfile } from '../entities/candidate-profile.entity';
import { validateDocxPackageInWorker } from './docx-package-worker';

const ALLOWED = new Map([
  ['.pdf', { mime: 'application/pdf', signature: Buffer.from('%PDF-') }],
  ['.doc', { mime: 'application/msword', signature: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) }],
  ['.docx', { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', signature: Buffer.from([0x50, 0x4b, 0x03, 0x04]) }],
]);
export const MAX_CV_UPLOAD_BYTES = 5 * 1024 * 1024;

export async function validateCvUpload(file: Express.Multer.File, maxBytes: number): Promise<string> {
  if (!file?.buffer?.length) throw new BadRequestException('Choose a CV file to upload.');
  if (file.size > maxBytes || file.buffer.length > maxBytes) throw new BadRequestException(`Your CV exceeds the maximum file size of ${Math.floor(maxBytes / 1024 / 1024)} MB.`);
  const extension = extname(file.originalname).toLowerCase();
  const rule = ALLOWED.get(extension);
  if (extension === '.zip' || (file.mimetype === 'application/zip' && extension !== '.docx')) {
    throw new BadRequestException('ZIP files are not supported. Please upload a PDF, DOC, or DOCX CV.');
  }
  if (extension === '.mp4' || extension === '.mov' || extension === '.avi' || file.mimetype.startsWith('video/')) {
    throw new BadRequestException('Video files are not supported. Please upload a PDF, DOC, or DOCX CV.');
  }
  if (['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(extension) || file.mimetype.startsWith('image/')) {
    throw new BadRequestException('Image files are not supported. Please upload a document.');
  }
  if (!rule) throw new BadRequestException('This file type is not supported. Please upload a PDF, DOC, or DOCX CV.');
  const acceptedMimeTypes = extension === '.docx'
    ? [rule?.mime, 'application/zip', 'application/octet-stream']
    : [rule?.mime, 'application/octet-stream'];
  if (!acceptedMimeTypes.includes(file.mimetype) || !file.buffer.subarray(0, rule.signature.length).equals(rule.signature)) {
    throw new BadRequestException('The file extension and content do not match. Upload an unmodified PDF, DOC, or DOCX document.');
  }
  if (extension === '.docx') await validateDocxPackageInWorker(file.buffer);
  return extension;
}

@Injectable()
export class CandidateCvService {
  constructor(
    @InjectRepository(CandidateProfile) private readonly profiles: Repository<CandidateProfile>,
    private readonly config: ConfigService,
  ) {}

  async upload(userId: string, file: Express.Multer.File) {
    const configuredLimit = Number(this.config.get('CANDIDATE_CV_MAX_BYTES', MAX_CV_UPLOAD_BYTES));
    const maxBytes = Number.isSafeInteger(configuredLimit) && configuredLimit > 0
      ? Math.min(configuredLimit, MAX_CV_UPLOAD_BYTES)
      : MAX_CV_UPLOAD_BYTES;
    const extension = await validateCvUpload(file, maxBytes);
    let profile = await this.profileWithStorageKey(userId);
    if (!profile) profile = this.profiles.create({ userId });
    const directory = this.storageDirectory();
    await mkdir(directory, { recursive: true });
    const storageKey = `${randomUUID()}${extension}`;
    const target = join(directory, storageKey);
    const temporary = `${target}.upload`;
    await writeFile(temporary, file.buffer, { flag: 'wx' });
    await rename(temporary, target);
    const oldKey = profile.cvStorageKey;
    profile.cvStorageKey = storageKey;
    profile.cvOriginalName = file.originalname.replace(/[\\/\0]/g, '').slice(0, 255);
    profile.cvMimeType = file.mimetype;
    profile.cvSizeBytes = file.size;
    profile.cvUploadedAt = new Date();
    try {
      await this.profiles.save(profile);
    } catch (error) {
      await rm(target, { force: true });
      throw error;
    }
    if (oldKey) await rm(this.filePath(oldKey), { force: true });
    return { originalName: profile.cvOriginalName, mimeType: profile.cvMimeType, sizeBytes: profile.cvSizeBytes, uploadedAt: profile.cvUploadedAt };
  }

  async download(userId: string) {
    const profile = await this.profileWithStorageKey(userId);
    if (!profile?.cvStorageKey || !profile.cvOriginalName || !profile.cvMimeType) throw new NotFoundException('There is no CV saved to this profile yet.');
    const filePath = this.filePath(profile.cvStorageKey);
    try {
      const file = createReadStream(filePath);
      await new Promise<void>((resolvePromise, reject) => {
        file.once('open', () => resolvePromise());
        file.once('error', reject);
      });
      return { file, originalName: profile.cvOriginalName, mimeType: profile.cvMimeType };
    } catch {
      throw new NotFoundException('The saved CV file is unavailable. Please upload it again.');
    }
  }

  async readForAuthorizedRecruiter(userId: string, signal?: AbortSignal) {
    const profile = await this.profileWithStorageKey(userId);
    if (!profile?.cvStorageKey || !profile.cvOriginalName || !profile.cvMimeType) throw new NotFoundException('There is no CV saved to this candidate profile yet.');
    try {
      return { buffer: await readFile(this.filePath(profile.cvStorageKey), { signal }), originalName: profile.cvOriginalName, mimeType: profile.cvMimeType };
    } catch {
      if (signal?.aborted) { const error = new Error('The request was cancelled.'); error.name = 'AbortError'; throw error; }
      throw new NotFoundException('The saved CV file is unavailable. The candidate may need to upload it again.');
    }
  }

  async remove(userId: string) {
    const profile = await this.profileWithStorageKey(userId);
    if (!profile?.cvStorageKey) throw new NotFoundException('There is no CV saved to this profile yet.');
    const filePath = this.filePath(profile.cvStorageKey);
    const backupPath = `${filePath}.${randomUUID()}.remove`;
    let movedFile = false;
    try {
      await rename(filePath, backupPath);
      movedFile = true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
    profile.cvStorageKey = null;
    profile.cvOriginalName = null;
    profile.cvMimeType = null;
    profile.cvSizeBytes = null;
    profile.cvUploadedAt = null;
    try {
      await this.profiles.save(profile);
    } catch (error) {
      if (movedFile) await rename(backupPath, filePath);
      throw error;
    }
    if (movedFile) await rm(backupPath, { force: true });
    return { removed: true };
  }

  private storageDirectory() {
    const configured = this.config.get<string>('CANDIDATE_CV_STORAGE_DIR', './private/cvs');
    return resolve(process.cwd(), configured);
  }
  private filePath(key: string) {
    const safeKey = key.split(/[\\/]/).pop() ?? '';
    if (safeKey !== key) throw new NotFoundException('The saved CV file is unavailable.');
    return join(this.storageDirectory(), safeKey);
  }
  private profileWithStorageKey(userId: string) {
    return this.profiles.createQueryBuilder('profile').addSelect('profile.cvStorageKey').where('profile.userId = :userId', { userId }).getOne();
  }
}
