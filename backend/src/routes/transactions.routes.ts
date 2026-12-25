import { Router } from 'express';
import { listTransactionFilterOptions, listTransactions } from '../controllers/transactions.controller';

export const transactionsRouter = Router();
transactionsRouter.get('/filters', (request, response, next) => {
  void listTransactionFilterOptions(request, response).catch(next);
});
transactionsRouter.get('/search', (request, response, next) => {
  void listTransactions(request, response).catch(next);
});
transactionsRouter.get('/', (request, response, next) => {
  void listTransactions(request, response).catch(next);
});
