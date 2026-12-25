import { GenericStatementParser } from '../generic/generic-statement.parser';
import { parseStatementDate } from '../generic/date.util';
import { StatementMetadata } from '../statement-parser.interface';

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

  override extractMetadata(text: string): StatementMetadata {
    const metadata = super.extractMetadata(text);
    if (metadata.statementStartDate && metadata.statementEndDate) return metadata;

    // HDFC card statements commonly print a billing cycle as "26 Jun - 25 Jul 2026".
    const cycle = text.match(/billing\s+cycle\s*[:\-]?\s*(\d{1,2}\s+[A-Za-z]{3,9})\s*[-–]\s*(\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})/i);
    if (!cycle) return metadata;
    const year = cycle[2].match(/\d{4}$/)?.[0];
    const statementStartDate = year ? parseStatementDate(`${cycle[1]} ${year}`) : null;
    const statementEndDate = parseStatementDate(cycle[2]);
    return { ...metadata, statementStartDate, statementEndDate };
  }
}
