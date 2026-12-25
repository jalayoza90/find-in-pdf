import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Types } from 'mongoose';
import { Transaction } from './transaction.model';

describe('Transaction schema', () => {
  it('stores numeric amounts, INR default, and unverified extraction state', () => {
    const transaction = new Transaction({
      statementId: new Types.ObjectId(),
      transactionDate: new Date('2025-04-02T00:00:00.000Z'),
      description: 'POS PETROL STATION',
      amount: 1250,
      debitAmount: 1250,
      creditAmount: null,
      transactionType: 'DEBIT',
      searchText: 'pos petrol station other',
      extractionConfidence: 0.9,
      transactionFingerprint: 'a'.repeat(64),
      extractionOccurrence: 1
    });

    assert.equal(transaction.validateSync(), undefined);
    assert.equal(transaction.amount, 1250);
    assert.equal(transaction.currency, 'INR');
    assert.equal(transaction.category, 'OTHER');
    assert.equal(transaction.isVerified, false);
  });

  it('defines the statement fingerprint uniqueness and filtering indexes', () => {
    const indexes = Transaction.schema.indexes();
    assert.ok(indexes.some(([keys, options]) => keys.statementId === 1 && keys.transactionFingerprint === 1 && options.unique === true));
    assert.ok(indexes.some(([keys]) => keys.transactionDate === 1));
    assert.ok(indexes.some(([keys]) => keys.searchText === 'text'));
    assert.ok(indexes.some(([keys]) => keys.bankName === 1 && keys.accountLastFour === 1 && keys.transactionDate === -1));
  });
});
