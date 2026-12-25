import { Request, Response } from 'express';
import { transactionSearchSchema } from '../validators/transaction-search.validator';
import { getTransactionFilterOptions, searchTransactions } from '../services/transactions/transaction-search.service';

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
