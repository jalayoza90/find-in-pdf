import * as XLSX from 'xlsx';
import { Transaction } from '../../models/transaction.model';
import { classifyMerchant } from '../classification/merchant-classification.service';
import { buildTransactionFilter } from '../transactions/transaction-search.service';
import { transactionSearchSchema } from '../../validators/transaction-search.validator';
import { TransactionExportRequest } from '../../validators/transaction-export.validator';

const MAX_EXPORT_ROWS = 50000;

export class ExportLimitError extends Error {}

export interface TransactionExportResult {
  buffer: Buffer;
  fileName: string;
  transactionCount: number;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

function safeFilePart(value: string): string {
  return value.normalize('NFKD').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48);
}

function exportFileName(request: TransactionExportRequest): string {
  if (request.mode === 'selected') return `Selected_Transactions_${new Date().getFullYear()}.xlsx`;
  const term = request.filters?.q?.trim();
  const startYear = request.filters?.startDate?.slice(0, 4);
  const endYear = request.filters?.endDate?.slice(0, 4);
  const year = startYear && startYear === endYear ? startYear : String(new Date().getFullYear());
  const name = term ? safeFilePart(term) : 'Filtered';
  return `${name || 'Filtered'}_Transactions_${year}.xlsx`;
}

export async function exportTransactions(request: TransactionExportRequest): Promise<TransactionExportResult> {
  let filter;
  let sort: Record<string, 1 | -1> = { transactionDate: -1, _id: -1 };
  if (request.mode === 'selected') {
    filter = { _id: { $in: request.selectedIds } };
  } else {
    const query = transactionSearchSchema.parse(request.filters ?? {});
    filter = buildTransactionFilter(query);
    const direction: 1 | -1 = query.sortOrder === 'asc' ? 1 : -1;
    sort = { [query.sortBy]: direction, _id: direction };
  }

  const documents = await Transaction.find(filter)
    .select('-transactionFingerprint -extractionOccurrence -searchText -__v')
    .sort(sort)
    .limit(MAX_EXPORT_ROWS + 1)
    .lean();
  if (documents.length > MAX_EXPORT_ROWS) {
    throw new ExportLimitError(`Exports are limited to ${MAX_EXPORT_ROWS.toLocaleString()} transactions. Narrow the filters and try again.`);
  }

  const transactions = documents.map((transaction) => {
    const classification = classifyMerchant(transaction.description, transaction.merchantName);
    const category = transaction.category === 'OTHER' ? classification.category : transaction.category;
    return {
      'Transaction Date': transaction.transactionDate ? new Date(transaction.transactionDate) : null,
      'Posting Date': transaction.postingDate ? new Date(transaction.postingDate) : null,
      Description: transaction.description,
      Merchant: transaction.merchantName ?? classification.merchantName ?? '',
      Category: category,
      'Subcategory': transaction.subCategory ?? '',
      Bank: transaction.bankName ?? '',
      'Account Type': transaction.accountType ?? '',
      'Account Last Four': transaction.accountLastFour ?? '',
      Debit: transaction.debitAmount ?? 0,
      Credit: transaction.creditAmount ?? 0,
      Amount: transaction.amount,
      Currency: transaction.currency,
      'Transaction Type': transaction.transactionType,
      'Reference Number': transaction.referenceNumber ?? '',
      Verified: transaction.isVerified ? 'Yes' : 'No',
      'Extraction Confidence': transaction.extractionConfidence
    };
  });

  const debit = roundCurrency(documents.reduce((sum, row) => sum + (row.debitAmount ?? 0), 0));
  const credit = roundCurrency(documents.reduce((sum, row) => sum + (row.creditAmount ?? 0), 0));
  const categoryTotals = new Map<string, { count: number; debit: number; credit: number }>();
  for (const row of documents) {
    const category = row.category === 'OTHER'
      ? classifyMerchant(row.description, row.merchantName).category
      : row.category;
    const totals = categoryTotals.get(category) ?? { count: 0, debit: 0, credit: 0 };
    totals.count += 1;
    totals.debit += row.debitAmount ?? 0;
    totals.credit += row.creditAmount ?? 0;
    categoryTotals.set(category, totals);
  }

  const workbook = XLSX.utils.book_new();
  const transactionSheet = XLSX.utils.json_to_sheet(transactions);
  transactionSheet['!cols'] = [
    { wch: 16 }, { wch: 16 }, { wch: 42 }, { wch: 24 }, { wch: 18 }, { wch: 18 },
    { wch: 18 }, { wch: 20 }, { wch: 18 }, { wch: 14 }, { wch: 14 }, { wch: 14 },
    { wch: 10 }, { wch: 18 }, { wch: 24 }, { wch: 12 }, { wch: 22 }
  ];
  transactionSheet['!freeze'] = { xSplit: 0, ySplit: 1, topLeftCell: 'A2', activePane: 'bottomLeft', state: 'frozen' };
  if (transactions.length) transactionSheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: transactions.length, c: 16 } }) };
  XLSX.utils.book_append_sheet(workbook, transactionSheet, 'Transactions');

  const summarySheet = XLSX.utils.aoa_to_sheet([
    ['Statement Analyzer Export Summary', ''],
    ['Export scope', request.mode === 'selected' ? 'Selected transactions' : 'All transactions matching active filters'],
    ['Transaction count', documents.length],
    ['Total debit', debit],
    ['Total credit', credit],
    ['Total expenditure', debit],
    ['Generated at', new Date()]
  ]);
  summarySheet['!cols'] = [{ wch: 28 }, { wch: 48 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Summary');

  const categoryRows = [...categoryTotals.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([category, totals]) => ({
      Category: category,
      Transactions: totals.count,
      Debit: roundCurrency(totals.debit),
      Credit: roundCurrency(totals.credit),
      Expenditure: roundCurrency(totals.debit)
    }));
  const categorySheet = XLSX.utils.json_to_sheet(categoryRows, { header: ['Category', 'Transactions', 'Debit', 'Credit', 'Expenditure'] });
  categorySheet['!cols'] = [{ wch: 22 }, { wch: 16 }, { wch: 16 }, { wch: 16 }, { wch: 18 }];
  if (categoryRows.length) categorySheet['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: categoryRows.length, c: 4 } }) };
  XLSX.utils.book_append_sheet(workbook, categorySheet, 'Category Summary');

  return {
    buffer: XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' }),
    fileName: exportFileName(request),
    transactionCount: documents.length
  };
}
