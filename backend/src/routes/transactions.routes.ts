import { Router } from 'express';
import { exportTransactionResults, listTransactionFilterOptions, listTransactions } from '../controllers/transactions.controller';

export const transactionsRouter = Router();
transactionsRouter.post('/export', (request, response, next) => {
  void exportTransactionResults(request, response).catch(next);
});
transactionsRouter.get('/filters', (request, response, next) => {
  void listTransactionFilterOptions(request, response).catch(next);
});
transactionsRouter.get('/search', (request, response, next) => {
  void listTransactions(request, response).catch(next);
});
transactionsRouter.get('/', (request, response, next) => {
  void listTransactions(request, response).catch(next);
});
