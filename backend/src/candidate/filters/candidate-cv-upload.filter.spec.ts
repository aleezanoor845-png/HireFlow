import multer = require('multer');
import { CandidateCvUploadFilter } from './candidate-cv-upload.filter';

describe('CandidateCvUploadFilter', () => {
  function hostFor(response: { status: jest.Mock; json: jest.Mock }) {
    return { switchToHttp: () => ({ getResponse: () => response }) } as never;
  }

  it('returns a clear response when the multipart size limit is exceeded', () => {
    const response = { status: jest.fn().mockReturnThis(), json: jest.fn() };
    const error = new multer.MulterError('LIMIT_FILE_SIZE');
    new CandidateCvUploadFilter().catch(error, hostFor(response));
    expect(response.status).toHaveBeenCalledWith(413);
    expect(response.json).toHaveBeenCalledWith(expect.objectContaining({ message: 'Your CV exceeds the maximum file size of 5 MB.' }));
  });
});
