import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractStatementPdf, PdfDocumentReader, PdfExtractionDependencies
} from './pdf-extraction.service';

class FakePdfReader implements PdfDocumentReader {
  screenshotCalls: number[][] = [];

  constructor(private readonly pageText: string) {}

  async getText(): Promise<{ total: number; pages: Array<{ num: number; text: string }> }> {
    return { total: 1, pages: [{ num: 1, text: this.pageText }] };
  }

  async getScreenshot(options?: { partial?: number[] }): Promise<{ pages: Array<{ data: Uint8Array }> }> {
    this.screenshotCalls.push(options?.partial ?? []);
    return { pages: [{ data: new Uint8Array(Buffer.from('synthetic image bytes')) }] };
  }

  async destroy(): Promise<void> {}
}

function dependencies(reader: FakePdfReader, recognizedText: string): PdfExtractionDependencies {
  return {
    createReader: () => reader,
    ocr: { recognizePages: async (images) => {
      assert.equal(images.length, 1);
      return [recognizedText];
    } }
  };
}

describe('PDF extraction pipeline', () => {
  it('uses OCR for a scanned page and returns normalized transactions for review', async () => {
    const reader = new FakePdfReader('');
    const extracted = await extractStatementPdf(Buffer.from('%PDF synthetic'), dependencies(reader, [
      'HDFC Bank Credit Card Statement',
      'Transaction Date Description Debit Credit',
      '02/04/2025 PETROL STATION 1,250.00 DR'
    ].join('\n')));

    assert.deepEqual(reader.screenshotCalls, [[1]]);
    assert.equal(extracted.extractionMethod, 'OCR');
    assert.equal(extracted.bankName, 'HDFC Bank');
    assert.equal(extracted.transactions.length, 1);
    assert.equal(extracted.transactions[0].debitAmount, 1250);
    assert.equal(extracted.transactions[0].isVerified, false);
    assert.equal(extracted.transactions[0].sourcePageNumber, 1);
  });

  it('keeps selectable text extraction on text-based statements without invoking OCR', async () => {
    const text = [
      'HDFC Bank Savings Account Statement',
      'Transaction Date Description Debit Credit Balance',
      '01/04/2025 UPI PAYMENT TO MARKET 750.00 DR',
      '02/04/2025 TRANSFER FROM EMPLOYER 25,000.00 CR',
      '03/04/2025 ELECTRICITY BILL PAYMENT 1,450.00 DR',
      '04/04/2025 MOBILE BILL PAYMENT 800.00 DR'
    ].join('\n');
    const reader = new FakePdfReader(text);
    const extracted = await extractStatementPdf(Buffer.from('%PDF synthetic'), {
      createReader: () => reader,
      ocr: { recognizePages: async () => { throw new Error('OCR should not run for selectable text'); } }
    });

    assert.equal(extracted.extractionMethod, 'TEXT');
    assert.equal(extracted.transactions.length, 4);
    assert.equal(reader.screenshotCalls.length, 0);
  });
});
