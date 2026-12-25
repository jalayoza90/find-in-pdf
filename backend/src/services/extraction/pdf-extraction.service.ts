import { PDFParse } from 'pdf-parse';
import { env } from '../../config/env';
import { parserRegistry } from '../../parsers/parser-registry';
import { NormalizedTransaction } from '../../parsers/statement-parser.interface';
import { ocrService } from './ocr.service';
import { extractedTransactionSchema } from './transaction-extraction.schema';

export type ExtractionMethod = 'TEXT' | 'OCR' | 'HYBRID';

export interface PdfExtractionResult {
  bankName: string | null;
  accountType: 'CREDIT_CARD' | 'SAVINGS_ACCOUNT' | 'CURRENT_ACCOUNT' | null;
  accountLastFour: string | null;
  statementStartDate: string | null;
  statementEndDate: string | null;
  parser: string;
  parserConfidence: number;
  extractionMethod: ExtractionMethod;
  totalPages: number;
  transactions: NormalizedTransaction[];
  warnings: string[];
  rejectedCount: number;
}

export interface PdfDocumentReader {
  getText(options?: { cellSeparator?: string }): Promise<{ total: number; pages: Array<{ num: number; text: string }> }>;
  getScreenshot(options?: { partial?: number[]; scale?: number; imageDataUrl?: boolean; imageBuffer?: boolean }): Promise<{ pages: Array<{ data: Buffer | Uint8Array }> }>;
  destroy(): Promise<void>;
}

export interface PdfExtractionDependencies {
  createReader(buffer: Buffer): PdfDocumentReader;
  ocr: { recognizePages(images: Buffer[]): Promise<string[]> };
}

const defaultDependencies: PdfExtractionDependencies = {
  createReader: (buffer) => new PDFParse({ data: new Uint8Array(buffer) }),
  ocr: ocrService
};

function meaningfulCharacters(text: string): number {
  return (text.match(/[\p{L}\p{N}]/gu) ?? []).length;
}

function hasTransactionRows(text: string): boolean {
  const lines = text.split(/\r?\n/);
  const datedAmountRows = lines.filter((line) =>
    /^\s*(?:\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}|\d{4}[-/.]\d{1,2}[-/.]\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4})\b/.test(line)
    && /(?:\d[\d,]*\.\d{2}|\b\d[\d,]*\s*(?:DR|CR)\b)/i.test(line)
  );
  return datedAmountRows.length > 0;
}

function uniqueWarnings(items: string[]): string[] {
  return [...new Set(items)];
}

function errorMessage(error: unknown): string {
  const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : '';
  if (/password/i.test(name)) return 'This PDF is encrypted or password protected. Upload an unlocked copy to continue.';
  return 'The PDF could not be read. It may be damaged, encrypted, or unsupported.';
}

export async function extractStatementPdf(
  buffer: Buffer,
  dependencies: PdfExtractionDependencies = defaultDependencies
): Promise<PdfExtractionResult> {
  const parser = dependencies.createReader(buffer);
  try {
    const textResult = await parser.getText({ cellSeparator: '\t' });
    const pageTexts = textResult.pages.map((page) => ({ pageNumber: page.num, text: page.text }));
    const allText = pageTexts.map((page) => page.text).join('\n');
    const textWasMeaningful = meaningfulCharacters(allText) >= 80;
    let ocrPages = pageTexts.filter((page) => meaningfulCharacters(page.text) < 24).map((page) => page.pageNumber);
    if (!textWasMeaningful || !hasTransactionRows(allText)) {
      ocrPages = pageTexts.map((page) => page.pageNumber);
    }

    const warnings: string[] = [];
    let extractionMethod: ExtractionMethod = 'TEXT';
    if (ocrPages.length) {
      if (ocrPages.length > env.maxOcrPages) {
        throw new Error(`OCR page limit exceeded (${env.maxOcrPages}).`);
      }
      const screenshotResult = await parser.getScreenshot({
        partial: ocrPages,
        scale: 3.5,
        imageDataUrl: false,
        imageBuffer: true
      });
      const images = screenshotResult.pages
        .map((page) => page.data)
        .filter((data): data is Uint8Array => data instanceof Uint8Array)
        .map((data) => Buffer.from(data));
      if (images.length !== ocrPages.length) throw new Error('Unable to render all pages selected for OCR.');
      const recognized = await dependencies.ocr.recognizePages(images);
      for (let index = 0; index < ocrPages.length; index += 1) {
        const target = pageTexts.find((page) => page.pageNumber === ocrPages[index]);
        if (target && recognized[index].trim()) {
          target.text = [target.text, recognized[index]].filter(Boolean).join('\n');
        }
      }
      extractionMethod = textWasMeaningful ? 'HYBRID' : 'OCR';
      warnings.push('OCR was used for scanned or text-poor pages. Review flagged rows before relying on their values.');
    }

    const combinedText = pageTexts.map((page) => page.text).join('\n');
    const selected = parserRegistry.select(combinedText);
    const metadata = selected.parser.extractMetadata(combinedText);
    const candidates = selected.parser.extractTransactions(pageTexts);
    const validation = selected.parser.validateExtraction(candidates);
    const schemaRejected: number[] = [];
    const transactions = validation.transactions.filter((transaction, index) => {
      const result = extractedTransactionSchema.safeParse(transaction);
      if (!result.success) schemaRejected.push(index);
      return result.success;
    });
    if (schemaRejected.length) warnings.push(`${schemaRejected.length} normalized record(s) failed schema validation and were omitted.`);
    if (selected.parser.name === 'GenericStatementParser') warnings.push('Statement format was not recognized; the generic parser was used.');
    if (!metadata.bankName) warnings.push('Bank could not be identified from statement content.');
    if (!metadata.statementStartDate || !metadata.statementEndDate) warnings.push('Statement period could not be identified from statement content.');

    return {
      ...metadata,
      parser: selected.parser.name,
      parserConfidence: selected.confidence,
      extractionMethod,
      totalPages: textResult.total,
      transactions,
      warnings: uniqueWarnings([...warnings, ...validation.warnings]),
      rejectedCount: validation.rejectedCount + schemaRejected.length
    };
  } catch (error) {
    if (error instanceof Error && (error.message.startsWith('OCR page limit exceeded') || error.message.toLowerCase().includes('password'))) throw error;
    throw new Error(errorMessage(error));
  } finally {
    await parser.destroy();
  }
}
