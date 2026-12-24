import { GenericStatementParser } from '../generic/generic-statement.parser';

export class ICICIStatementParser extends GenericStatementParser {
  override readonly name = 'ICICIStatementParser';
  protected override readonly columnAliases = {
    date: ['transaction date', 'txn date', 'date'], postingDate: ['value date', 'value dt'],
    description: ['transaction remarks', 'remarks', 'description', 'particulars'],
    debit: ['debit', 'withdrawal'], credit: ['credit', 'deposit'],
    reference: ['reference number', 'ref no', 'cheque number', 'utr']
  };
  override detectFormat(text: string): number {
    return /\bICICI\s+(?:BANK|CREDIT\s+CARD|STATEMENT)\b/i.test(text) ? 0.96 : 0;
  }
}
