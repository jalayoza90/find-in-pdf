import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { transactionSearchSchema } from '../../validators/transaction-search.validator';
import { buildTransactionFilter, searchPatterns } from './transaction-search.service';

describe('server-side transaction search query building', () => {
  it('expands petroleum to known fuel aliases', () => {
    const patterns = searchPatterns('petroleum').map((pattern) => pattern.value.toUpperCase());
    assert.ok(patterns.includes('HPCL'));
    assert.ok(patterns.includes('IOCL'));
    assert.ok(patterns.includes('BHARAT PETROLEUM'));
  });

  it('combines date, amount, category, bank, account, and transaction-type filters', () => {
    const parsed = transactionSearchSchema.parse({
      q: 'electricity', startDate: '2025-04-01', endDate: '2025-04-30', bankName: 'HDFC',
      accountLastFour: '1234', category: 'UTILITIES', transactionType: 'DEBIT',
      minAmount: '100', maxAmount: '5000', page: '2', pageSize: '50'
    });
    const filter = buildTransactionFilter(parsed) as Record<string, unknown>;
    const clauses = filter.$and as Array<Record<string, unknown>>;
    assert.equal(clauses.length, 7);
    assert.deepEqual(clauses[1], { bankName: { $regex: 'HDFC', $options: 'i' } });
    assert.deepEqual(clauses[2], { accountLastFour: '1234' });
    assert.deepEqual(clauses[3], { transactionType: 'DEBIT' });
    assert.deepEqual(clauses[4], { amount: { $gte: 100, $lte: 5000 } });
    assert.ok((clauses[5].$or as unknown[]).length > 1);
    assert.ok((clauses[6].$or as unknown[]).length > 1);
    assert.equal(parsed.page, 2);
  });

  it('rejects malformed dates, invalid card digits, and inverted amount ranges', () => {
    assert.equal(transactionSearchSchema.safeParse({ startDate: '01/04/2025' }).success, false);
    assert.equal(transactionSearchSchema.safeParse({ accountLastFour: '123' }).success, false);
    assert.equal(transactionSearchSchema.safeParse({ minAmount: 20, maxAmount: 10 }).success, false);
  });

  it('escapes regular-expression syntax in untrusted search terms', () => {
    const patterns = searchPatterns('[');
    assert.equal(patterns.length, 1);
    assert.equal(patterns[0].value, '[');
  });
});
