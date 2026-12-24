import { GenericStatementParser } from '../generic/generic-statement.parser';

export class HDFCStatementParser extends GenericStatementParser {
  override readonly name = 'HDFCStatementParser';
  protected override readonly columnAliases = {
    date: ['date', 'transaction date', 'txn date'], postingDate: ['value dt', 'value date'],
    description: ['narration', 'particulars', 'description'],
    debit: ['withdrawal amt', 'withdrawal', 'debit'], credit: ['deposit amt', 'deposit', 'credit'],
    reference: ['chq/ref no', 'cheque/ref no', 'ref no', 'utr']
  };
  override detectFormat(text: string): number {
    return /\bHDFC\s+(?:BANK|CREDIT\s+CARD|STATEMENT)\b/i.test(text) ? 0.96 : 0;
  }
}
