import { Request, Response } from 'express';
import { transactionSearchSchema } from '../validators/transaction-search.validator';
import { getTransactionFilterOptions, searchTransactions } from '../services/transactions/transaction-search.service';
import { ExportLimitError, exportTransactions } from '../services/export/transaction-export.service';
import { transactionExportSchema } from '../validators/transaction-export.validator';

export async function listTransactions(request: Request, response: Response): Promise<void> {
  const parsed = transactionSearchSchema.safeParse(request.query);
  if (!parsed.success) {
    response.status(400).json({ error: {
      code: 'INVALID_SEARCH_FILTERS',
      message: 'One or more search filters are invalid.',
      details: parsed.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }))
    } });
    return;
  }
  const result = await searchTransactions(parsed.data);
  response.json(result);
}

export async function listTransactionFilterOptions(_request: Request, response: Response): Promise<void> {
  response.json(await getTransactionFilterOptions());
}

export async function exportTransactionResults(request: Request, response: Response): Promise<void> {
  const parsed = transactionExportSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({ error: {
      code: 'INVALID_EXPORT_REQUEST',
      message: 'The export request is invalid.',
      details: parsed.error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message }))
    } });
    return;
  }
  try {
    const result = await exportTransactions(parsed.data);
    response.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    response.setHeader('Content-Disposition', `attachment; filename="${result.fileName}"`);
    response.setHeader('X-Exported-Count', String(result.transactionCount));
    response.send(result.buffer);
  } catch (error) {
    if (error instanceof ExportLimitError) {
      response.status(413).json({ error: { code: 'EXPORT_LIMIT_EXCEEDED', message: error.message } });
      return;
    }
    throw error;
  }
}
