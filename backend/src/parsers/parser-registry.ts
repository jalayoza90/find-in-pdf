import { AxisStatementParser } from './axis/axis-statement.parser';
import { GenericStatementParser } from './generic/generic-statement.parser';
import { HDFCStatementParser } from './hdfc/hdfc-statement.parser';
import { ICICIStatementParser } from './icici/icici-statement.parser';
import { KotakStatementParser } from './kotak/kotak-statement.parser';
import { SBIStatementParser } from './sbi/sbi-statement.parser';
import { StatementParser } from './statement-parser.interface';

export class ParserRegistry {
  private readonly parsers: StatementParser[] = [
    new HDFCStatementParser(), new ICICIStatementParser(), new SBIStatementParser(),
    new AxisStatementParser(), new KotakStatementParser(), new GenericStatementParser()
  ];

  select(text: string): { parser: StatementParser; confidence: number } {
    const matches = this.parsers
      .map((parser) => ({ parser, confidence: parser.detectFormat(text) }))
      .sort((left, right) => right.confidence - left.confidence);
    return matches[0];
  }
}

export const parserRegistry = new ParserRegistry();
