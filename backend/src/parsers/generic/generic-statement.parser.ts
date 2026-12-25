import {
  NormalizedTransaction, ParserTransactionCandidate, ParserValidation,
  StatementMetadata, StatementParser, TransactionType
} from '../statement-parser.interface';
import { extractDatesAtStart, parseStatementDate } from './date.util';

const DATE_AT_START = /^\s*(?:\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4})\b/i;
const MONEY = /(?:₹|\bINR\s*)\s*\(?-?[\d,]+(?:\.\d{1,2})?\)?\s*(?:DR|CR)?|\(?-?[\d,]+\.\d{1,2}\)?\s*(?:DR|CR)?|\b[\d,]+\s*(?:DR|CR)\b/gi;
const HEADER = /\b(transaction\s+date|txn\s+date|value\s+date|particulars|description|withdrawal|deposit|debit|credit|balance)\b/i;
const SKIP_ROW = /^(?:opening|closing|available|ledger|minimum|total|subtotal|statement\s+period|page\s+\d|reward\s+points|payment\s+summary|interest\s+summary|debit\s+total|credit\s+total)\b/i;
const CREDIT_HINT = /\b(?:REFUND|REVERSAL|CASHBACK|PAYMENT\s+RECEIVED|INTEREST\s+CREDIT|CREDIT\s+ADJUSTMENT)\b/i;
const REFERENCE = /\b(?:UTR|RRN|REF(?:ERENCE)?|AUTH(?:ORIZATION)?)\s*[:#-]?\s*([A-Z0-9-]{6,})\b/i;

interface MoneyValue { amount: number; direction: TransactionType | null; }

function parseMoney(raw: string): MoneyValue | null {
  const directionMatch = raw.match(/\b(DR|CR)\b/i);
  const direction = directionMatch ? (directionMatch[1].toUpperCase() === 'CR' ? 'CREDIT' : 'DEBIT') : null;
  const negative = /^\s*\(/.test(raw) || /-/.test(raw);
  const numeric = raw.replace(/INR|₹|DR|CR|[(),\s]/gi, '').replace(/,/g, '');
  const amount = Number(numeric);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return { amount: Math.round(Math.abs(amount) * 100) / 100, direction: direction ?? (negative ? 'DEBIT' : null) };
}

function findMoney(text: string): { values: MoneyValue[]; description: string } {
  const matches = [...text.matchAll(MONEY)];
  const values = matches.map((match) => parseMoney(match[0])).filter((value): value is MoneyValue => value !== null);
  const description = text.replace(MONEY, ' ').replace(/[\t|]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
  return { values, description };
}

function extractReference(description: string): string | null {
  const match = description.match(REFERENCE);
  return match?.[1] ?? null;
}

function isRepeatedHeader(line: string): boolean {
  return HEADER.test(line) && !DATE_AT_START.test(line);
}

function isPossibleSummary(line: string): boolean {
  return SKIP_ROW.test(line.trim()) || /\b(?:total\s+debits?|total\s+credits?|opening\s+balance|closing\s+balance)\b/i.test(line);
}

export class GenericStatementParser implements StatementParser {
  readonly name: string = 'GenericStatementParser';
  protected readonly columnAliases = {
    date: ['transaction date', 'txn date', 'tran date', 'date'],
    postingDate: ['posting date', 'value date', 'value dt'],
    description: ['description', 'particulars', 'narration', 'transaction details', 'transaction remarks'],
    debit: ['debit', 'withdrawal', 'withdrawals', 'withdrawal amt'],
    credit: ['credit', 'deposit', 'deposits', 'deposit amt'],
    reference: ['reference number', 'ref no', 'chq/ref no', 'cheque number', 'utr']
  };

  detectFormat(text: string): number {
    return /\b(?:transaction\s+date|txn\s+date|date)\b/i.test(text) && /\b(?:debit|withdrawal|credit|deposit|amount)\b/i.test(text) ? 0.45 : 0.1;
  }

  extractMetadata(text: string): StatementMetadata {
    const bankName = detectBankName(text);
    const upper = text.toUpperCase();
    const accountType = /CREDIT\s*CARD|CARD\s*STATEMENT/.test(upper)
      ? 'CREDIT_CARD'
      : /CURRENT\s+ACCOUNT/.test(upper) ? 'CURRENT_ACCOUNT'
        : /SAVINGS?\s+ACCOUNT/.test(upper) ? 'SAVINGS_ACCOUNT' : null;
    const accountField = text.match(/(?:ACCOUNT|CARD)(?:\s+(?:NO\.?|NUMBER))?\s*[:#-]?\s*([Xx*0-9 -]{4,})/i)?.[1] ?? '';
    const accountDigits = accountField.replace(/\D/g, '');
    const period = text.match(/(?:statement\s+period|period|from)\s*[:\-]?\s*((?:\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4}))\s*(?:to|[-–])\s*((?:\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4}))/i);
    return {
      bankName,
      accountType,
      accountLastFour: accountDigits.length >= 4 ? accountDigits.slice(-4) : null,
      statementStartDate: period ? parseStatementDate(period[1]) : null,
      statementEndDate: period ? parseStatementDate(period[2]) : null
    };
  }

  extractTransactions(pages: Array<{ pageNumber: number; text: string }>): ParserTransactionCandidate[] {
    const candidates: ParserTransactionCandidate[] = [];
    for (const page of pages) {
      const tableCandidates = this.extractTabularTransactions(page.pageNumber, page.text);
      if (tableCandidates.length) {
        candidates.push(...tableCandidates);
        continue;
      }
      let current: { line: string; continuation: string[] } | null = null;
      const flush = (): void => {
        if (!current) return;
        const joined = [current.line, ...current.continuation].join(' ');
        const dateParts = extractDatesAtStart(joined);
        if (!dateParts.dates.length) { current = null; return; }
        const money = findMoney(dateParts.remainder);
        const description = money.description.replace(/^[-–|\s]+|[-–|\s]+$/g, '').trim();
        if (money.values.length && description && !isPossibleSummary(description)) {
          const explicit = money.values.find((value) => value.direction !== null)?.direction ?? null;
          candidates.push({
            dateText: dateParts.dates[0],
            postingDateText: dateParts.dates[1] ?? null,
            description,
            amountTexts: money.values.map((value) => `${value.amount.toFixed(2)}${value.direction ? ` ${value.direction === 'CREDIT' ? 'CR' : 'DR'}` : ''}`),
            explicitDirection: explicit,
            referenceNumber: extractReference(description),
            pageNumber: page.pageNumber,
            confidence: dateParts.dates.length > 1 ? 0.86 : 0.76
          });
        }
        current = null;
      };

      for (const rawLine of page.text.split(/\r?\n/)) {
        const line = rawLine.trim();
        if (!line || isRepeatedHeader(line)) continue;
        if (DATE_AT_START.test(line)) {
          flush();
          current = { line, continuation: [] };
          continue;
        }
        if (current && !isPossibleSummary(line) && !/^\s*(?:page\s+)?\d+(?:\s+of\s+\d+)?\s*$/i.test(line)) {
          current.continuation.push(line);
        }
      }
      flush();
    }
    return candidates;
  }

  private extractTabularTransactions(pageNumber: number, text: string): ParserTransactionCandidate[] {
    const lines = text.split(/\r?\n/);
    const candidates: ParserTransactionCandidate[] = [];
    let header: { indexes: Record<string, number>; lineIndex: number } | null = null;
    const findIndex = (cells: string[], aliases: string[]): number => cells.findIndex((cell) => {
      const normalized = cell.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      return aliases.some((alias) => {
        const normalizedAlias = alias.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        return normalized === normalizedAlias || normalized.includes(normalizedAlias);
      });
    });

    for (let lineIndex = 0; lineIndex < lines.length; lineIndex += 1) {
      const line = lines[lineIndex];
      if (!line.includes('\t')) continue;
      const cells = line.split('\t').map((cell) => cell.trim());
      const indexes = {
        date: findIndex(cells, this.columnAliases.date),
        postingDate: findIndex(cells, this.columnAliases.postingDate),
        description: findIndex(cells, this.columnAliases.description),
        debit: findIndex(cells, this.columnAliases.debit),
        credit: findIndex(cells, this.columnAliases.credit),
        reference: findIndex(cells, this.columnAliases.reference)
      };
      if (indexes.date >= 0 && indexes.description >= 0 && (indexes.debit >= 0 || indexes.credit >= 0)) {
        header = { indexes, lineIndex };
        break;
      }
    }
    if (!header) return candidates;

    const { indexes } = header;
    for (const line of lines.slice(header.lineIndex + 1)) {
      if (!line.includes('\t')) continue;
      const cells = line.split('\t').map((cell) => cell.trim());
      const dateText = cells[indexes.date] ?? '';
      if (!parseStatementDate(dateText)) continue;
      const description = (cells[indexes.description] ?? '').trim();
      if (!description || isPossibleSummary(description)) continue;
      const amountTexts: string[] = [];
      const debitText = indexes.debit >= 0 ? cells[indexes.debit] ?? '' : '';
      const creditText = indexes.credit >= 0 ? cells[indexes.credit] ?? '' : '';
      const debit = findMoney(debitText).values[0];
      const credit = findMoney(creditText).values[0];
      if (debit) amountTexts.push(`${debit.amount.toFixed(2)} DR`);
      if (credit) amountTexts.push(`${credit.amount.toFixed(2)} CR`);
      if (!amountTexts.length) continue;
      const refCell = indexes.reference >= 0 ? cells[indexes.reference] : '';
      candidates.push({
        dateText,
        postingDateText: indexes.postingDate >= 0 ? cells[indexes.postingDate] ?? null : null,
        description,
        amountTexts,
        explicitDirection: debit && !credit ? 'DEBIT' : credit && !debit ? 'CREDIT' : null,
        referenceNumber: refCell?.match(/[A-Z0-9-]{6,}/i)?.[0] ?? extractReference(description),
        pageNumber,
        confidence: 0.94
      });
    }
    return candidates;
  }

  normalizeTransaction(candidate: ParserTransactionCandidate): NormalizedTransaction | null {
    const transactionDate = parseStatementDate(candidate.dateText);
    const postingDate = candidate.postingDateText ? parseStatementDate(candidate.postingDateText) : null;
    const values = candidate.amountTexts.map(parseMoney).filter((value): value is MoneyValue => value !== null);
    if (!transactionDate || values.length === 0 || !candidate.description) return null;

    let debitAmount: number | null = null;
    let creditAmount: number | null = null;
    let confidence = candidate.confidence;
    const marked = values.filter((value) => value.direction !== null);
    if (marked.length > 1) {
      debitAmount = marked.find((value) => value.direction === 'DEBIT')?.amount ?? null;
      creditAmount = marked.find((value) => value.direction === 'CREDIT')?.amount ?? null;
      confidence = 0.55;
    } else if (marked.length) {
      const transaction = marked[0];
      if (transaction.direction === 'CREDIT') creditAmount = transaction.amount;
      else debitAmount = transaction.amount;
      confidence = Math.max(confidence, 0.93);
    } else if (values.length >= 3) {
      if (values[0].amount > 0) debitAmount = values[0].amount;
      if (values[1].amount > 0) creditAmount = values[1].amount;
      confidence = 0.72;
    } else {
      const direction = candidate.explicitDirection ?? (CREDIT_HINT.test(candidate.description) ? 'CREDIT' : 'DEBIT');
      if (direction === 'CREDIT') creditAmount = values[0].amount;
      else debitAmount = values[0].amount;
      if (values.length > 1) confidence = Math.min(confidence, 0.65);
    }

    if (debitAmount !== null && creditAmount !== null) confidence = Math.min(confidence, 0.55);
    const transactionType: TransactionType = creditAmount !== null && debitAmount === null ? 'CREDIT' : 'DEBIT';
    const amount = transactionType === 'CREDIT' ? creditAmount : debitAmount;
    if (amount === null || amount <= 0) return null;
    return {
      transactionDate,
      postingDate,
      description: candidate.description,
      merchantName: null,
      amount,
      debitAmount,
      creditAmount,
      currency: 'INR',
      transactionType,
      referenceNumber: candidate.referenceNumber,
      extractionConfidence: confidence,
      isVerified: false,
      needsReview: confidence < 0.8,
      sourcePageNumber: candidate.pageNumber
    };
  }

  validateExtraction(candidates: ParserTransactionCandidate[]): ParserValidation {
    const transactions: NormalizedTransaction[] = [];
    let rejectedCount = 0;
    for (const candidate of candidates) {
      const transaction = this.normalizeTransaction(candidate);
      if (!transaction) { rejectedCount += 1; continue; }
      transactions.push(transaction);
    }
    const warnings: string[] = [];
    if (rejectedCount) warnings.push(`${rejectedCount} transaction-like row(s) lacked a valid date or amount and were omitted.`);
    const reviewCount = transactions.filter((transaction) => transaction.needsReview).length;
    if (reviewCount) warnings.push(`${reviewCount} transaction(s) have low extraction confidence and need review.`);
    if (!transactions.length) warnings.push('No transaction rows could be confidently normalized from this statement.');
    return { transactions, warnings, rejectedCount };
  }
}

export function detectBankName(text: string): string | null {
  const patterns: Array<[RegExp, string]> = [
    [/\bHDFC\s+(?:BANK|CREDIT\s+CARD|STATEMENT)\b/i, 'HDFC Bank'],
    [/\bICICI\s+(?:BANK|CREDIT\s+CARD|STATEMENT)\b/i, 'ICICI Bank'],
    [/\bSTATE\s+BANK\s+OF\s+INDIA\b|\bSBI\s+(?:BANK|CARD|STATEMENT)\b/i, 'SBI'],
    [/\bAXIS\s+(?:BANK|CREDIT\s+CARD|STATEMENT)\b/i, 'Axis Bank'],
    [/\bKOTAK\s+(?:MAHINDRA\s+)?(?:BANK|CREDIT\s+CARD|STATEMENT)\b/i, 'Kotak Bank']
  ];
  return patterns.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}
