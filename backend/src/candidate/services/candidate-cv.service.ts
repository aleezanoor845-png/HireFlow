import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { Repository } from 'typeorm';
import { CandidateProfile } from '../entities/candidate-profile.entity';

const ALLOWED = new Map([
  ['.pdf', { mime: 'application/pdf', signature: Buffer.from('%PDF-') }],
  ['.doc', { mime: 'application/msword', signature: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]) }],
  ['.docx', { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', signature: Buffer.from([0x50, 0x4b, 0x03, 0x04]) }],
]);
export const MAX_CV_UPLOAD_BYTES = 5 * 1024 * 1024;

export function validateCvUpload(file: Express.Multer.File, maxBytes: number): string {
  if (!file?.buffer?.length) throw new BadRequestException('Choose a CV file to upload.');
  if (file.size > maxBytes) throw new BadRequestException(`CV files must be ${Math.floor(maxBytes / 1024 / 1024)} MB or smaller.`);
  const extension = extname(file.originalname).toLowerCase();
  const rule = ALLOWED.get(extension);
  if (!rule || file.mimetype !== rule.mime || !file.buffer.subarray(0, rule.signature.length).equals(rule.signature)) {
    throw new BadRequestException('Upload a valid PDF, DOC, or DOCX file.');
  }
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
    const extension = validateCvUpload(file, maxBytes);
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
