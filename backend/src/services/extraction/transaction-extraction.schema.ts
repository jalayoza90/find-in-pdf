import { z } from 'zod';

export const extractedTransactionSchema = z.object({
  transactionDate: z.iso.date(),
  postingDate: z.iso.date().nullable(),
  description: z.string().min(1).max(2000),
  merchantName: z.string().max(200).nullable(),
  amount: z.number().finite().positive(),
  debitAmount: z.number().finite().positive().nullable(),
  creditAmount: z.number().finite().positive().nullable(),
  currency: z.literal('INR'),
  transactionType: z.enum(['DEBIT', 'CREDIT']),
  referenceNumber: z.string().max(100).nullable(),
  extractionConfidence: z.number().min(0).max(1),
  isVerified: z.literal(false),
  needsReview: z.boolean(),
  sourcePageNumber: z.number().int().positive()
});
