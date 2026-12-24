import { Request, Response } from 'express';
import { Statement } from '../models/statement.model';
import { saveUploadedStatement, StagedUpload } from '../services/statements/statement-upload.service';

export async function uploadStatements(request: Request, response: Response): Promise<void> {
  const files = (request.files ?? []) as StagedUpload[];
  if (files.length === 0) {
    response.status(400).json({ error: { code: 'NO_FILES', message: 'Choose at least one PDF to upload.' } });
    return;
  }

  const results = [];
  for (const file of files) results.push(await saveUploadedStatement(file));
  const hasFailure = results.some((result) => result.status === 'FAILED');
  response.status(hasFailure ? 207 : 200).json({ results });
}

export async function listStatements(_request: Request, response: Response): Promise<void> {
  const statements = await Statement.find()
    .select('-contentHash -filePath -__v')
    .sort({ uploadedAt: -1 })
    .limit(200)
    .lean();
  response.json({ statements });
}
