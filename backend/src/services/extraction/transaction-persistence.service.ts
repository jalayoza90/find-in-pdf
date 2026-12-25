import { createHash } from 'node:crypto';
import { Types } from 'mongoose';
import { NormalizedTransaction, StatementMetadata } from '../../parsers/statement-parser.interface';
import { Transaction } from '../../models/transaction.model';
import { classifyMerchant } from '../classification/merchant-classification.service';

interface FingerprintedTransaction {
  transaction: NormalizedTransaction;
  fingerprint: string;
  occurrence: number;
}

export interface PersistedTransactionsSummary {
  extractedCount: number;
  insertedCount: number;
  removedStaleCount: number;
  totalTransactions: number;
  totalDebit: number;
  totalCredit: number;
}

function stableAmount(value: number | null): string {
  return value === null ? '' : value.toFixed(2);
}

function fingerprintBase(transaction: NormalizedTransaction): string {
  return [
    transaction.transactionDate,
    transaction.postingDate ?? '',
    transaction.description.normalize('NFKC').replace(/\s+/g, ' ').trim().toUpperCase(),
    transaction.transactionType,
    stableAmount(transaction.amount),
    stableAmount(transaction.debitAmount),
    stableAmount(transaction.creditAmount),
    (transaction.referenceNumber ?? '').trim().toUpperCase()
  ].join('|');
}

export function buildOccurrenceFingerprints(transactions: NormalizedTransaction[]): FingerprintedTransaction[] {
  const occurrences = new Map<string, number>();
  return transactions.map((transaction) => {
    const base = fingerprintBase(transaction);
    const occurrence = (occurrences.get(base) ?? 0) + 1;
    occurrences.set(base, occurrence);
    const fingerprint = createHash('sha256').update(`${base}|${occurrence}`).digest('hex');
    return { transaction, fingerprint, occurrence };
  });
}

async function readStatementTotals(statementId: Types.ObjectId): Promise<Omit<PersistedTransactionsSummary, 'extractedCount' | 'insertedCount' | 'removedStaleCount'>> {
  const [totals] = await Transaction.aggregate([
    { $match: { statementId } },
    { $group: {
      _id: null,
      totalTransactions: { $sum: 1 },
      totalDebit: { $sum: { $ifNull: ['$debitAmount', 0] } },
      totalCredit: { $sum: { $ifNull: ['$creditAmount', 0] } }
    } }
  ]);
  return {
    totalTransactions: totals?.totalTransactions ?? 0,
    totalDebit: Math.round((totals?.totalDebit ?? 0) * 100) / 100,
    totalCredit: Math.round((totals?.totalCredit ?? 0) * 100) / 100
  };
}

export async function persistExtractedTransactions(
  statementId: Types.ObjectId,
  transactions: NormalizedTransaction[],
  metadata: StatementMetadata
): Promise<PersistedTransactionsSummary> {
  await Transaction.init();
  const fingerprinted = buildOccurrenceFingerprints(transactions);
  let insertedCount = 0;
  let removedStaleCount = 0;

  // An empty extraction can be a parser/OCR failure. Keep previously persisted rows intact for review.
  if (fingerprinted.length) {
    const operations = fingerprinted.map(({ transaction, fingerprint, occurrence }) => {
      const classification = classifyMerchant(transaction.description, transaction.merchantName);
      return {
      updateOne: {
        filter: { statementId, transactionFingerprint: fingerprint },
        update: { $setOnInsert: {
          statementId,
          transactionDate: new Date(`${transaction.transactionDate}T00:00:00.000Z`),
          postingDate: transaction.postingDate ? new Date(`${transaction.postingDate}T00:00:00.000Z`) : null,
          description: transaction.description,
          merchantName: classification.merchantName,
          category: classification.category,
          amount: transaction.amount,
          debitAmount: transaction.debitAmount,
          creditAmount: transaction.creditAmount,
          currency: transaction.currency,
          transactionType: transaction.transactionType,
          bankName: metadata.bankName,
          accountType: metadata.accountType,
          accountLastFour: metadata.accountLastFour,
          referenceNumber: transaction.referenceNumber,
          searchText: [transaction.description, classification.merchantName, classification.category, metadata.bankName, metadata.accountLastFour]
            .filter(Boolean).join(' ').toLowerCase(),
          extractionConfidence: transaction.extractionConfidence,
          isVerified: false,
          sourcePageNumber: transaction.sourcePageNumber,
          transactionFingerprint: fingerprint,
          extractionOccurrence: occurrence
        } },
        upsert: true
      }
      };
    });

    const result = await Transaction.bulkWrite(operations, { ordered: false });
    insertedCount = result.upsertedCount;
    const currentFingerprints = fingerprinted.map((item) => item.fingerprint);
    const staleResult = await Transaction.deleteMany({
      statementId,
      isVerified: false,
      transactionFingerprint: { $nin: currentFingerprints }
    });
    removedStaleCount = staleResult.deletedCount;
  }

  return {
    extractedCount: transactions.length,
    insertedCount,
    removedStaleCount,
    ...await readStatementTotals(statementId)
  };
}
