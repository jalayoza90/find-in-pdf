import { Router } from 'express';
import { extractStatement, listStatements, uploadStatements } from '../controllers/statements.controller';
import { pdfUpload } from '../middleware/pdf-upload.middleware';

export const statementsRouter = Router();
statementsRouter.post('/upload', pdfUpload.array('files'), (request, response, next) => {
  void uploadStatements(request, response).catch(next);
});
statementsRouter.get('/', (request, response, next) => {
  void listStatements(request, response).catch(next);
});
statementsRouter.post('/:id/extract', (request, response, next) => {
  void extractStatement(request, response).catch(next);
});
