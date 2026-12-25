import { Request, Response } from 'express';
import { Statement } from '../models/statement.model';
import { saveUploadedStatement, StagedUpload } from '../services/statements/statement-upload.service';
import { storageService } from '../services/storage/local-storage.service';
import { extractStatementPdf } from '../services/extraction/pdf-extraction.service';
import { persistExtractedTransactions } from '../services/extraction/transaction-persistence.service';
import mongoose from 'mongoose';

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
  response.json({ statements: statements.map((statement) => ({
    id: String(statement._id),
    fileName: statement.fileName,
    originalFileName: statement.originalFileName,
    fileSize: statement.fileSize,
    bankName: statement.bankName,
    accountType: statement.accountType,
    accountLastFour: statement.accountLastFour,
    statementStartDate: statement.statementStartDate,
    statementEndDate: statement.statementEndDate,
    totalTransactions: statement.totalTransactions,
    processingStatus: statement.processingStatus,
    uploadedAt: statement.uploadedAt,
    processedAt: statement.processedAt,
    errorMessage: statement.errorMessage
  })) });
}

export async function extractStatement(request: Request, response: Response): Promise<void> {
  const { id } = request.params;
  if (!mongoose.isValidObjectId(id)) {
    response.status(400).json({ error: { code: 'INVALID_STATEMENT_ID', message: 'Statement ID is invalid.' } });
    return;
  }
  const lockExpiredBefore = new Date(Date.now() - 30 * 60 * 1000);
  const statement = await Statement.findOneAndUpdate({
    _id: id,
    $or: [
      { processingStatus: { $ne: 'PROCESSING' } },
      { processingStatus: 'PROCESSING', $or: [
        { processingStartedAt: null },
        { processingStartedAt: { $lt: lockExpiredBefore } }
      ] }
    ]
  }, { $set: { processingStatus: 'PROCESSING', processingStartedAt: new Date(), errorMessage: null } }, { new: true });
  if (!statement) {
    const exists = await Statement.exists({ _id: id });
    response.status(exists ? 409 : 404).json({ error: {
      code: exists ? 'STATEMENT_PROCESSING' : 'STATEMENT_NOT_FOUND',
      message: exists ? 'This statement is already being processed.' : 'Statement was not found.'
    } });
    return;
  }

  try {
    const pdf = await storageService.read(statement.filePath);
    const extraction = await extractStatementPdf(pdf);
    const persistence = await persistExtractedTransactions(statement._id, extraction.transactions, extraction);
    const reviewRequired = extraction.transactions.length === 0 || extraction.transactions.some((transaction) => transaction.needsReview);
    await Statement.updateOne({ _id: statement._id }, { $set: {
      bankName: extraction.bankName,
      accountType: extraction.accountType,
      accountLastFour: extraction.accountLastFour,
      statementStartDate: extraction.statementStartDate ? new Date(`${extraction.statementStartDate}T00:00:00.000Z`) : null,
      statementEndDate: extraction.statementEndDate ? new Date(`${extraction.statementEndDate}T00:00:00.000Z`) : null,
      statementMonth: extraction.statementEndDate?.slice(0, 7) ?? null,
      totalTransactions: persistence.totalTransactions,
      totalDebit: persistence.totalDebit,
      totalCredit: persistence.totalCredit,
      processingStatus: reviewRequired ? 'REVIEW_REQUIRED' : 'PROCESSED',
      processingStartedAt: null,
      processedAt: new Date(),
      errorMessage: null
    } });
    response.json({ statementId: String(statement._id), extraction, persistence });
  } catch (error) {
    const publicMessage = error instanceof Error && error.message.startsWith('OCR page limit exceeded')
      ? error.message
      : error instanceof Error ? error.message : 'Extraction failed.';
    await Statement.updateOne({ _id: statement._id }, { $set: {
      processingStatus: 'FAILED', processingStartedAt: null, processedAt: new Date(), errorMessage: publicMessage
    } });
    response.status(422).json({ error: { code: 'EXTRACTION_FAILED', message: publicMessage } });
  }
}
