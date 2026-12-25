import 'dotenv/config';

const port = Number(process.env.PORT ?? 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT must be a valid TCP port');
}

const maxPdfSizeMb = Number(process.env.MAX_PDF_SIZE_MB ?? 25);
const maxFilesPerUpload = Number(process.env.MAX_FILES_PER_UPLOAD ?? 10);
if (!Number.isInteger(maxPdfSizeMb) || maxPdfSizeMb < 1 || maxPdfSizeMb > 100) {
  throw new Error('MAX_PDF_SIZE_MB must be an integer between 1 and 100');
}
const maxOcrPages = Number(process.env.MAX_OCR_PAGES ?? 40);
if (!Number.isInteger(maxOcrPages) || maxOcrPages < 1 || maxOcrPages > 100) {
  throw new Error('MAX_OCR_PAGES must be an integer between 1 and 100');
}
if (!Number.isInteger(maxFilesPerUpload) || maxFilesPerUpload < 1 || maxFilesPerUpload > 20) {
  throw new Error('MAX_FILES_PER_UPLOAD must be an integer between 1 and 20');
}

export const env = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  port,
  mongoUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/statement_analyzer',
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:4200',
  maxPdfSizeBytes: maxPdfSizeMb * 1024 * 1024,
  maxPdfSizeMb,
  maxFilesPerUpload,
  maxOcrPages,
  ocrLanguage: process.env.OCR_LANGUAGE ?? 'eng',
  ocrDataPath: process.env.OCR_DATA_PATH,
  storageDirectory: process.env.STORAGE_DIRECTORY ?? './private-storage'
};
