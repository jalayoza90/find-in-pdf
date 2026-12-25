import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NormalizedTransaction } from '../../parsers/statement-parser.interface';
import { buildOccurrenceFingerprints } from './transaction-persistence.service';

const transaction: NormalizedTransaction = {
  transactionDate: '2025-04-02',
  postingDate: null,
  description: 'POS PETROL STATION',
  merchantName: null,
  amount: 1000,
  debitAmount: 1000,
  creditAmount: null,
  currency: 'INR',
  transactionType: 'DEBIT',
  referenceNumber: null,
  extractionConfidence: 0.92,
  isVerified: false,
  needsReview: false,
  sourcePageNumber: 1
};

describe('statement-scoped transaction fingerprinting', () => {
  it('is stable on reprocessing and retains identical same-statement occurrences', () => {
    const repeatedRows = [transaction, { ...transaction }, { ...transaction, description: 'POS GROCERY' }];
    const firstRun = buildOccurrenceFingerprints(repeatedRows);
    const secondRun = buildOccurrenceFingerprints(repeatedRows);

    assert.deepEqual(firstRun.map((row) => row.fingerprint), secondRun.map((row) => row.fingerprint));
    assert.notEqual(firstRun[0].fingerprint, firstRun[1].fingerprint);
    assert.equal(firstRun[0].occurrence, 1);
    assert.equal(firstRun[1].occurrence, 2);
    assert.equal(new Set(firstRun.map((row) => row.fingerprint)).size, 3);
  });

  it('normalizes description spacing and case before building a key', () => {
    const first = buildOccurrenceFingerprints([transaction])[0].fingerprint;
    const changedDisplay = buildOccurrenceFingerprints([{ ...transaction, description: 'pos   petrol station' }])[0].fingerprint;
    assert.equal(first, changedDisplay);
  });
});
