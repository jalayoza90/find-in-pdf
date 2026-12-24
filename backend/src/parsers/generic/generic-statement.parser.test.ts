import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseStatementDate } from './date.util';
import { GenericStatementParser } from './generic-statement.parser';
import { HDFCStatementParser } from '../hdfc/hdfc-statement.parser';

describe('statement date normalization', () => {
  it('supports Indian numeric, ISO, and month-name dates', () => {
    assert.equal(parseStatementDate('31/12/2025'), '2025-12-31');
    assert.equal(parseStatementDate('2025-12-31'), '2025-12-31');
    assert.equal(parseStatementDate('7 Jan 26'), '2026-01-07');
    assert.equal(parseStatementDate('31/02/2025'), null);
  });
});

describe('generic statement parser', () => {
  const parser = new GenericStatementParser();

  it('parses dated rows and wrapped descriptions without treating balances as transactions', () => {
    const candidates = parser.extractTransactions([{ pageNumber: 1, text: [
      'Transaction Date Description Debit Credit Balance',
      '01/04/2025 Opening Balance 10,000.00',
      '02/04/2025 UPI AMAZON INDIA',
      'ORDER 12345 520.00 DR',
      '03/04/2025 CASHBACK REVERSAL 50.00 CR',
      'Closing Balance 9,530.00'
    ].join('\n') }]);

    const results = parser.validateExtraction(candidates);
    assert.equal(results.transactions.length, 2);
    assert.equal(results.transactions[0].description, 'UPI AMAZON INDIA ORDER 12345');
    assert.equal(results.transactions[0].debitAmount, 520);
    assert.equal(results.transactions[0].transactionType, 'DEBIT');
    assert.equal(results.transactions[1].creditAmount, 50);
    assert.equal(results.transactions[1].transactionType, 'CREDIT');
    assert.equal(results.transactions[0].postingDate, null);
    assert.equal(results.transactions[0].isVerified, false);
  });

  it('uses bank table headers to map debit and credit columns and keeps reference numbers', () => {
    const bankParser = new HDFCStatementParser();
    const result = bankParser.validateExtraction(bankParser.extractTransactions([{
      pageNumber: 2,
      text: [
        'Transaction Date\tValue Date\tNarration\tChq/Ref No\tWithdrawal Amt\tDeposit Amt\tClosing Balance',
        '05/04/2025\t06/04/2025\tPETROL STATION\tUTR12345678\t1,250.00\t\t22,000.00',
        '07/04/2025\t07/04/2025\tCARD REFUND\tREF87654321\t\t200.00\t22,200.00'
      ].join('\n')
    }]));

    assert.equal(result.transactions.length, 2);
    assert.equal(result.transactions[0].debitAmount, 1250);
    assert.equal(result.transactions[0].postingDate, '2025-04-06');
    assert.equal(result.transactions[0].referenceNumber, 'UTR12345678');
    assert.equal(result.transactions[1].creditAmount, 200);
    assert.equal(result.transactions[1].needsReview, false);
  });

  it('extracts bank, account type, last four digits, and statement period from content', () => {
    const hdfc = new HDFCStatementParser();
    const text = [
      'HDFC Bank Credit Card Statement',
      'Card Number: XXXX-XXXX-XXXX-1234',
      'Statement Period: 01/04/2025 to 30/04/2025'
    ].join('\n');
    assert.equal(hdfc.detectFormat(text), 0.96);
    assert.deepEqual(hdfc.extractMetadata(text), {
      bankName: 'HDFC Bank',
      accountType: 'CREDIT_CARD',
      accountLastFour: '1234',
      statementStartDate: '2025-04-01',
      statementEndDate: '2025-04-30'
    });
  });

  it('flags ambiguous amount and balance rows for manual review', () => {
    const [candidate] = parser.extractTransactions([{ pageNumber: 1, text: '10/04/2025 POS PURCHASE 900.00 8,100.00' }]);
    const transaction = parser.normalizeTransaction(candidate);
    assert.ok(transaction);
    assert.equal(transaction.amount, 900);
    assert.equal(transaction.needsReview, true);
    assert.equal(transaction.isVerified, false);
  });
});
