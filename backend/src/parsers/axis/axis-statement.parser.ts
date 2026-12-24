import { GenericStatementParser } from '../generic/generic-statement.parser';

export class AxisStatementParser extends GenericStatementParser {
  override readonly name = 'AxisStatementParser';
  protected override readonly columnAliases = {
    date: ['tran date', 'transaction date', 'date'], postingDate: ['value date', 'value dt'],
    description: ['particulars', 'description', 'narration'],
    debit: ['debit', 'withdrawal'], credit: ['credit', 'deposit'],
    reference: ['chq no', 'cheque number', 'reference number', 'ref no']
  };
  override detectFormat(text: string): number {
    return /\bAXIS\s+(?:BANK|CREDIT\s+CARD|STATEMENT)\b/i.test(text) ? 0.96 : 0;
  }
}
