import { GenericStatementParser } from '../generic/generic-statement.parser';

export class KotakStatementParser extends GenericStatementParser {
  override readonly name = 'KotakStatementParser';
  protected override readonly columnAliases = {
    date: ['transaction date', 'txn date', 'date'], postingDate: ['value date', 'value dt'],
    description: ['description', 'particulars', 'narration'],
    debit: ['withdrawals', 'withdrawal', 'debit'], credit: ['deposits', 'deposit', 'credit'],
    reference: ['ref no./cheque no.', 'ref no', 'reference number', 'cheque number']
  };
  override detectFormat(text: string): number {
    return /\bKOTAK\s+(?:MAHINDRA\s+)?(?:BANK|CREDIT\s+CARD|STATEMENT)\b/i.test(text) ? 0.96 : 0;
  }
}
