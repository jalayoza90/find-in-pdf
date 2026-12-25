import { FilterQuery } from 'mongoose';
import { Transaction, TransactionRecord } from '../../models/transaction.model';
import { TransactionSearchQuery } from '../../validators/transaction-search.validator';
import {
  categoryKeywords, classifyMerchant, matchingKeywordGroup, TRANSACTION_CATEGORIES, CATEGORY_KEYWORDS
} from '../classification/merchant-classification.service';

interface SearchPattern { value: string; wholeWord: boolean; }

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function tokenize(query: string): string[] {
  const matches = query.match(/"[^"]+"|[^\s,;|]+/g) ?? [];
  return matches.map((value) => value.replace(/^"|"$/g, '').trim()).filter(Boolean);
}

export function searchPatterns(query: string): SearchPattern[] {
  const patterns = new Map<string, SearchPattern>();
  const add = (value: string, wholeWord: boolean): void => {
    const normalized = value.trim();
    if (!normalized) return;
    const key = `${wholeWord ? 'word' : 'partial'}:${normalized.toUpperCase()}`;
    patterns.set(key, { value: normalized, wholeWord });
  };

  add(query, false);
  for (const term of tokenize(query)) {
    add(term, false);
    for (const alias of matchingKeywordGroup(term)) add(alias, true);
  }
  for (const alias of matchingKeywordGroup(query)) add(alias, true);
  return [...patterns.values()].slice(0, 100);
}

function searchConditions(patterns: SearchPattern[]): Array<Record<string, unknown>> {
  const fields = ['searchText', 'description', 'merchantName', 'category'];
  return patterns.flatMap(({ value, wholeWord }) => {
    const escaped = escapeRegex(value);
    const regex = wholeWord ? `(^|[^A-Z0-9])${escaped}($|[^A-Z0-9])` : escaped;
    return fields.map((field) => ({ [field]: { $regex: regex, $options: 'i' } }));
  });
}

export function buildTransactionFilter(query: TransactionSearchQuery): FilterQuery<TransactionRecord> {
  const and: Array<Record<string, unknown>> = [];
  if (query.startDate || query.endDate) {
    const date: Record<string, Date> = {};
    if (query.startDate) date.$gte = new Date(`${query.startDate}T00:00:00.000Z`);
    if (query.endDate) date.$lte = new Date(`${query.endDate}T23:59:59.999Z`);
    and.push({ transactionDate: date });
  }
  if (query.bankName) and.push({ bankName: { $regex: escapeRegex(query.bankName), $options: 'i' } });
  if (query.accountLastFour) and.push({ accountLastFour: query.accountLastFour });
  if (query.transactionType) and.push({ transactionType: query.transactionType });
  if (query.minAmount !== undefined || query.maxAmount !== undefined) {
    const amount: Record<string, number> = {};
    if (query.minAmount !== undefined) amount.$gte = query.minAmount;
    if (query.maxAmount !== undefined) amount.$lte = query.maxAmount;
    and.push({ amount });
  }
  if (query.category) {
    const aliases = categoryKeywords(query.category);
    if (aliases.length) {
      and.push({ $or: [
        { category: query.category },
        ...searchConditions(aliases.map((value) => ({ value, wholeWord: true })))
      ] });
    } else {
      and.push({ category: query.category });
      if (query.category === 'OTHER') {
        const allAliases = Object.values(CATEGORY_KEYWORDS).flat().map(escapeRegex).join('|');
        const categoryRegex = `(^|[^A-Z0-9])(?:${allAliases})(?=$|[^A-Z0-9])`;
        and.push({ $nor: [
          { description: { $regex: categoryRegex, $options: 'i' } },
          { merchantName: { $regex: categoryRegex, $options: 'i' } }
        ] });
      }
    }
  }
  if (query.q) {
    const conditions = searchConditions(searchPatterns(query.q));
    if (conditions.length) and.push({ $or: conditions });
  }
  if (!and.length) return {};
  return { $and: and } as FilterQuery<TransactionRecord>;
}

export interface TransactionSearchResult {
  transactions: Array<Record<string, unknown>>;
  pagination: { page: number; pageSize: number; totalRecords: number; totalPages: number };
  totals: { debit: number; credit: number; expenditure: number };
  filters: { q: string; category?: string; bankName?: string; accountLastFour?: string };
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export async function searchTransactions(query: TransactionSearchQuery): Promise<TransactionSearchResult> {
  const filter = buildTransactionFilter(query);
  const direction: 1 | -1 = query.sortOrder === 'asc' ? 1 : -1;
  const sort: Record<string, 1 | -1> = { [query.sortBy]: direction, _id: direction };
  const skip = (query.page - 1) * query.pageSize;
  const [documents, totalRecords, aggregate] = await Promise.all([
    Transaction.find(filter)
      .select('-transactionFingerprint -extractionOccurrence -searchText -__v')
      .sort(sort)
      .skip(skip)
      .limit(query.pageSize)
      .lean(),
    Transaction.countDocuments(filter),
    Transaction.aggregate([
      { $match: filter },
      { $group: {
        _id: null,
        debit: { $sum: { $ifNull: ['$debitAmount', 0] } },
        credit: { $sum: { $ifNull: ['$creditAmount', 0] } }
      } }
    ])
  ]);
  const totals = aggregate[0] ?? { debit: 0, credit: 0 };
  const transactions = documents.map((transaction) => {
    const classification = classifyMerchant(transaction.description, transaction.merchantName);
    return {
      id: String(transaction._id),
      statementId: String(transaction.statementId),
      transactionDate: transaction.transactionDate,
      postingDate: transaction.postingDate,
      description: transaction.description,
      merchantName: transaction.merchantName ?? classification.merchantName,
      category: transaction.category === 'OTHER' ? classification.category : transaction.category,
      subCategory: transaction.subCategory,
      amount: transaction.amount,
      debitAmount: transaction.debitAmount,
      creditAmount: transaction.creditAmount,
      currency: transaction.currency,
      transactionType: transaction.transactionType,
      bankName: transaction.bankName,
      accountType: transaction.accountType,
      accountLastFour: transaction.accountLastFour,
      referenceNumber: transaction.referenceNumber,
      extractionConfidence: transaction.extractionConfidence,
      isVerified: transaction.isVerified,
      createdAt: transaction.createdAt,
      updatedAt: transaction.updatedAt
    };
  });
  return {
    transactions,
    pagination: {
      page: query.page,
      pageSize: query.pageSize,
      totalRecords,
      totalPages: Math.ceil(totalRecords / query.pageSize)
    },
    totals: {
      debit: roundCurrency(totals.debit ?? 0),
      credit: roundCurrency(totals.credit ?? 0),
      expenditure: roundCurrency(totals.debit ?? 0)
    },
    filters: {
      q: query.q,
      ...(query.category ? { category: query.category } : {}),
      ...(query.bankName ? { bankName: query.bankName } : {}),
      ...(query.accountLastFour ? { accountLastFour: query.accountLastFour } : {})
    }
  };
}

export async function getTransactionFilterOptions(): Promise<{
  banks: string[];
  accounts: string[];
  categories: readonly string[];
}> {
  const [banks, accounts] = await Promise.all([
    Transaction.distinct('bankName', { bankName: { $type: 'string', $ne: '' } }),
    Transaction.distinct('accountLastFour', { accountLastFour: { $type: 'string', $ne: '' } })
  ]);
  return { banks: banks.sort(), accounts: accounts.sort(), categories: TRANSACTION_CATEGORIES };
}
