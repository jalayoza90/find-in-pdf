import multer from 'multer';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { env } from '../config/env';
import { stagingDirectory } from '../services/storage/local-storage.service';

export class PdfUploadValidationError extends Error {}

const disk = multer.diskStorage({
  destination: stagingDirectory,
  filename: (_request, _file, callback) => callback(null, `${randomUUID()}.part`)
});

export const pdfUpload = multer({
  storage: disk,
  limits: {
    fileSize: env.maxPdfSizeBytes,
    files: env.maxFilesPerUpload,
    fields: 0,
    parts: env.maxFilesPerUpload
  },
  fileFilter: (_request, file, callback) => {
    const extension = path.extname(file.originalname.replaceAll('\\', '/')).toLowerCase();
    if (extension !== '.pdf' || file.mimetype.toLowerCase() !== 'application/pdf') {
      callback(new PdfUploadValidationError('Each upload must have a .pdf filename and application/pdf MIME type.'));
      return;
    }
    callback(null, true);
  }
});
