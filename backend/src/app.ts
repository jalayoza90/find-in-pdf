import express from 'express';
import cors from 'cors';
import { databaseReady } from './config/database';
import { env } from './config/env';
import { statementsRouter } from './routes/statements.routes';
import multer from 'multer';
import { PdfUploadValidationError } from './middleware/pdf-upload.middleware';
import { transactionsRouter } from './routes/transactions.routes';

export const app = express();
app.disable('x-powered-by');
app.use(cors({ origin: env.frontendOrigin }));
app.use(express.json({ limit: '100kb' }));

app.get('/api/config', (_request, response) => {
  response.json({ maxPdfSizeBytes: env.maxPdfSizeBytes, maxPdfSizeMb: env.maxPdfSizeMb, maxFilesPerUpload: env.maxFilesPerUpload });
});
app.use('/api/statements', statementsRouter);
app.use('/api/transactions', transactionsRouter);

app.get('/api/health', (_request, response) => {
  const ready = databaseReady();
  response.status(ready ? 200 : 503).json({
    status: ready ? 'ok' : 'degraded',
    service: 'statement-analyzer-api',
    database: ready ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString()
  });
});

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  if (error instanceof PdfUploadValidationError) {
    response.status(400).json({ error: { code: 'INVALID_FILE_TYPE', message: error.message } });
    return;
  }
  if (error instanceof multer.MulterError) {
    if (error.code === 'LIMIT_FILE_SIZE') {
      response.status(413).json({ error: { code: 'FILE_TOO_LARGE', message: `Each PDF must be no larger than ${env.maxPdfSizeMb} MB.` } });
      return;
    }
    if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
      response.status(413).json({ error: { code: 'TOO_MANY_FILES', message: `Upload no more than ${env.maxFilesPerUpload} PDFs at once.` } });
      return;
    }
  }
  response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'The request could not be processed.' } });
});
