import { BadRequestException } from '@nestjs/common';
import { AccountAvatarService, MAX_ACCOUNT_AVATAR_BYTES } from './account-avatar.service';

describe('AccountAvatarService', () => {
  const service = new AccountAvatarService({ get: jest.fn(() => './unused-test-profile-images') } as never);
  const file = (buffer: Buffer, mimetype: string, originalname = 'profile.png') => ({
    buffer,
    size: buffer.length,
    mimetype,
    originalname,
  } as Express.Multer.File);

  it('rejects documents even if they are submitted as profile images', async () => {
    await expect(service.upload('user-1', file(Buffer.from('%PDF-1.7'), 'application/pdf', 'profile.pdf')))
      .rejects.toThrow(new BadRequestException('Documents are not accepted. Choose a PNG or JPG image.'));
  });

  it('rejects a mismatched image MIME type and file signature', async () => {
    await expect(service.upload('user-1', file(Buffer.from('%PDF-1.7'), 'image/png')))
      .rejects.toThrow(new BadRequestException('The file must be a genuine PNG or JPG image.'));
  });

  it('rejects image uploads larger than five megabytes', async () => {
    const buffer = Buffer.alloc(MAX_ACCOUNT_AVATAR_BYTES + 1);
    await expect(service.upload('user-1', file(buffer, 'image/png')))
      .rejects.toThrow(new BadRequestException('Profile images must be 5 MB or smaller.'));
  });
});
