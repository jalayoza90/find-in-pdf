export type TransactionType = 'DEBIT' | 'CREDIT';

export interface StatementMetadata {
  bankName: string | null;
  accountType: 'CREDIT_CARD' | 'SAVINGS_ACCOUNT' | 'CURRENT_ACCOUNT' | null;
  accountLastFour: string | null;
  statementStartDate: string | null;
  statementEndDate: string | null;
}

export interface NormalizedTransaction {
  transactionDate: string;
  postingDate: string | null;
  description: string;
  merchantName: string | null;
  amount: number;
  debitAmount: number | null;
  creditAmount: number | null;
  currency: 'INR';
  transactionType: TransactionType;
  referenceNumber: string | null;
  extractionConfidence: number;
  isVerified: false;
  needsReview: boolean;
  sourcePageNumber: number;
}

export interface ParserTransactionCandidate {
  dateText: string;
  postingDateText: string | null;
  description: string;
  amountTexts: string[];
  explicitDirection: TransactionType | null;
  referenceNumber: string | null;
  pageNumber: number;
  confidence: number;
}

export interface ParserValidation {
  transactions: NormalizedTransaction[];
  warnings: string[];
  rejectedCount: number;
}

export interface StatementParser {
  readonly name: string;
  detectFormat(text: string): number;
  extractMetadata(text: string): StatementMetadata;
  extractTransactions(pages: Array<{ pageNumber: number; text: string }>): ParserTransactionCandidate[];
  normalizeTransaction(candidate: ParserTransactionCandidate): NormalizedTransaction | null;
  validateExtraction(candidates: ParserTransactionCandidate[]): ParserValidation;
}
