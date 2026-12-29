import { z } from 'zod';
import { transactionFilterSchema } from './transaction-search.validator';

const exportFiltersSchema = transactionFilterSchema;

export const transactionExportSchema = z.object({
  mode: z.enum(['filtered', 'selected']),
  filters: exportFiltersSchema.optional(),
  selectedIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(5000).optional()
}).superRefine((value, context) => {
  if (value.mode === 'selected' && !value.selectedIds?.length) {
    context.addIssue({ code: 'custom', path: ['selectedIds'], message: 'Select at least one transaction to export.' });
  }
});

export type TransactionExportRequest = z.infer<typeof transactionExportSchema>;
