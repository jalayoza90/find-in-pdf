import { HttpClient, HttpEvent } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface UploadConfig {
  maxPdfSizeBytes: number;
  maxPdfSizeMb: number;
  maxFilesPerUpload: number;
}

export interface UploadedStatement {
  id: string;
  fileName: string;
  originalFileName: string;
  fileSize: number;
  processingStatus: string;
  uploadedAt: string;
  bankName?: string | null;
  accountType?: string | null;
  accountLastFour?: string | null;
  totalTransactions?: number;
  errorMessage?: string | null;
}

export interface ExtractedTransaction {
  transactionDate: string;
  postingDate: string | null;
  description: string;
  merchantName: string | null;
  amount: number;
  debitAmount: number | null;
  creditAmount: number | null;
  transactionType: 'DEBIT' | 'CREDIT';
  extractionConfidence: number;
  needsReview: boolean;
  sourcePageNumber: number;
}

export interface ExtractionResponse {
  statementId: string;
  persistence?: {
    extractedCount: number;
    insertedCount: number;
    removedStaleCount: number;
    totalTransactions: number;
    totalDebit: number;
    totalCredit: number;
  };
  extraction: {
    bankName: string | null;
    accountType: string | null;
    accountLastFour: string | null;
    statementStartDate: string | null;
    statementEndDate: string | null;
    parser: string;
    parserConfidence: number;
    extractionMethod: 'TEXT' | 'OCR' | 'HYBRID';
    totalPages: number;
    transactions: ExtractedTransaction[];
    warnings: string[];
    rejectedCount: number;
  };
}

export type UploadResult =
  | { status: 'UPLOADED'; statement: UploadedStatement }
  | { status: 'DUPLICATE'; originalFileName: string; message: string }
  | { status: 'FAILED'; originalFileName: string; error: string; retryable: boolean };

@Injectable({ providedIn: 'root' })
export class UploadService {
  private readonly http = inject(HttpClient);

  getConfig(): Observable<UploadConfig> {
    return this.http.get<UploadConfig>(`${environment.apiBaseUrl}/config`);
  }

  upload(file: File): Observable<HttpEvent<{ results: UploadResult[] }>> {
    const body = new FormData();
    body.append('files', file, file.name);
    return this.http.post<{ results: UploadResult[] }>(`${environment.apiBaseUrl}/statements/upload`, body, {
      observe: 'events',
      reportProgress: true
    });
  }

  getStatements(): Observable<{ statements: UploadedStatement[] }> {
    return this.http.get<{ statements: UploadedStatement[] }>(`${environment.apiBaseUrl}/statements`);
  }

  extractStatement(id: string): Observable<ExtractionResponse> {
    return this.http.post<ExtractionResponse>(`${environment.apiBaseUrl}/statements/${encodeURIComponent(id)}/extract`, {});
  }
}
