import { z } from 'zod';
import { TRANSACTION_CATEGORIES } from '../services/classification/merchant-classification.service';

const transactionSearchShape = {
  q: z.string().trim().max(120).optional().default(''),
  startDate: z.iso.date().optional(),
  endDate: z.iso.date().optional(),
  bankName: z.string().trim().max(100).optional(),
  accountLastFour: z.string().regex(/^\d{4}$/).optional(),
  category: z.enum(TRANSACTION_CATEGORIES).optional(),
  transactionType: z.enum(['DEBIT', 'CREDIT']).optional(),
  minAmount: z.coerce.number().finite().min(0).optional(),
  maxAmount: z.coerce.number().finite().min(0).optional(),
  page: z.coerce.number().int().min(1).max(100000).optional().default(1),
  pageSize: z.coerce.number().int().min(1).max(100).optional().default(25),
  sortBy: z.enum(['transactionDate', 'postingDate', 'amount', 'description', 'merchantName']).optional().default('transactionDate'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc')
};

export const transactionSearchSchema = z.object(transactionSearchShape).refine((query) => !query.startDate || !query.endDate || query.startDate <= query.endDate, {
  message: 'startDate must be on or before endDate',
  path: ['startDate']
}).refine((query) => query.minAmount === undefined || query.maxAmount === undefined || query.minAmount <= query.maxAmount, {
  message: 'minAmount must be less than or equal to maxAmount',
  path: ['minAmount']
});

const { page: _page, pageSize: _pageSize, ...transactionFilterShape } = transactionSearchShape;

export const transactionFilterSchema = z.object(transactionFilterShape).refine((query) => !query.startDate || !query.endDate || query.startDate <= query.endDate, {
  message: 'startDate must be on or before endDate',
  path: ['startDate']
}).refine((query) => query.minAmount === undefined || query.maxAmount === undefined || query.minAmount <= query.maxAmount, {
  message: 'minAmount must be less than or equal to maxAmount',
  path: ['minAmount']
});

export type TransactionSearchQuery = z.infer<typeof transactionSearchSchema>;
