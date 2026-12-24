import { GenericStatementParser } from '../generic/generic-statement.parser';

export class SBIStatementParser extends GenericStatementParser {
  override readonly name = 'SBIStatementParser';
  protected override readonly columnAliases = {
    date: ['txn date', 'transaction date', 'date'], postingDate: ['value date', 'value dt'],
    description: ['description', 'particulars', 'narration'],
    debit: ['debit', 'withdrawal'], credit: ['credit', 'deposit'],
    reference: ['ref no', 'reference number', 'cheque number', 'utr']
  };
  override detectFormat(text: string): number {
    return /\bSTATE\s+BANK\s+OF\s+INDIA\b|\bSBI\s+(?:BANK|CARD|STATEMENT)\b/i.test(text) ? 0.96 : 0;
  }
}
