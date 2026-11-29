import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common';
import multer = require('multer');

@Catch(multer.MulterError)
export class CandidateCvUploadFilter implements ExceptionFilter<multer.MulterError> {
  catch(exception: multer.MulterError, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    if (exception.code === 'LIMIT_FILE_SIZE') {
      return response.status(413).json({
        statusCode: 413,
        error: 'Payload Too Large',
        message: 'Your CV exceeds the maximum file size of 5 MB.',
      });
    }
    return response.status(400).json({
      statusCode: 400,
      error: 'Bad Request',
      message: 'The CV upload could not be processed. Choose one PDF, DOC, or DOCX file.',
    });
  }
}
