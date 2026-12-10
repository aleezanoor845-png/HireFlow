import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

export const MAX_ACCOUNT_AVATAR_BYTES = 5 * 1024 * 1024;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

@Injectable()
export class AccountAvatarService {
  constructor(private readonly config: ConfigService) {}

  async upload(userId: string, file: Express.Multer.File) {
    const kind = this.imageKind(file);
    const directory = this.storageDirectory();
    await mkdir(directory, { recursive: true });
    const target = this.filePath(userId, kind.extension);
    const temporary = `${target}.${randomUUID()}.tmp`;
    await writeFile(temporary, file.buffer, { flag: 'wx' });
    await rm(target, { force: true });
    await rename(temporary, target);
    await Promise.all(['.png', '.jpg'].filter((extension) => extension !== kind.extension).map((extension) => rm(this.filePath(userId, extension), { force: true })));
    return { uploaded: true, mimeType: kind.mimeType };
  }

  async get(userId: string) {
    for (const extension of ['.png', '.jpg']) {
      try {
        return { file: await readFile(this.filePath(userId, extension)), mimeType: extension === '.png' ? 'image/png' : 'image/jpeg' };
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
    throw new NotFoundException('No profile image has been uploaded.');
  }

  async remove(userId: string) {
    await Promise.all(['.png', '.jpg'].map((extension) => rm(this.filePath(userId, extension), { force: true })));
    return { removed: true };
  }

  private imageKind(file: Express.Multer.File) {
    if (!file?.buffer?.length) throw new BadRequestException('Choose a PNG or JPG profile image.');
    if (file.size > MAX_ACCOUNT_AVATAR_BYTES || file.buffer.length > MAX_ACCOUNT_AVATAR_BYTES) {
      throw new BadRequestException('Profile images must be 5 MB or smaller.');
    }
    if (file.buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE) && file.mimetype === 'image/png') {
      return { extension: '.png', mimeType: 'image/png' };
    }
    if (file.buffer.length >= 3 && file.buffer[0] === 0xff && file.buffer[1] === 0xd8 && file.buffer[2] === 0xff
      && ['image/jpeg', 'image/jpg'].includes(file.mimetype)) {
      return { extension: '.jpg', mimeType: 'image/jpeg' };
    }
    const extension = extname(file.originalname ?? '').toLowerCase();
    if (extension === '.pdf' || file.mimetype === 'application/pdf') throw new BadRequestException('Documents are not accepted. Choose a PNG or JPG image.');
    throw new BadRequestException('The file must be a genuine PNG or JPG image.');
  }

  private storageDirectory() {
    const configured = this.config.get<string>('CANDIDATE_CV_STORAGE_DIR', './private/cvs');
    return resolve(process.cwd(), configured, 'profile-images');
  }

  private filePath(userId: string, extension: string) {
    return join(this.storageDirectory(), `${userId}${extension}`);
  }
}
