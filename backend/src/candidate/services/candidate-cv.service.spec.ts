import { BadRequestException, NotFoundException } from '@nestjs/common';
import { CandidateCvService, validateCvUpload } from './candidate-cv.service';

describe('validateCvUpload', () => {
  const maxBytes = 5 * 1024 * 1024;

  it('accepts a PDF with a matching extension, MIME type, and signature', () => {
    expect(validateCvUpload({ originalname: 'resume.pdf', mimetype: 'application/pdf', size: 5, buffer: Buffer.from('%PDF-1.7') } as Express.Multer.File, maxBytes)).toBe('.pdf');
  });

  it('rejects a mismatched extension and content signature', () => {
    expect(() => validateCvUpload({ originalname: 'resume.pdf', mimetype: 'application/pdf', size: 5, buffer: Buffer.from('not a pdf') } as Express.Multer.File, maxBytes)).toThrow(BadRequestException);
  });

  it('rejects oversized uploads', () => {
    expect(() => validateCvUpload({ originalname: 'resume.pdf', mimetype: 'application/pdf', size: maxBytes + 1, buffer: Buffer.from('%PDF-1.7') } as Express.Multer.File, maxBytes)).toThrow(/5 MB/);
  });

  it('rejects unsupported file types', () => {
    expect(() => validateCvUpload({ originalname: 'resume.exe', mimetype: 'application/octet-stream', size: 3, buffer: Buffer.from('MZ!') } as Express.Multer.File, maxBytes)).toThrow(BadRequestException);
  });
});

describe('CandidateCvService', () => {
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
});
