import { HttpClient, HttpEvent } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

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
}

export type UploadResult =
  | { status: 'UPLOADED'; statement: UploadedStatement }
  | { status: 'DUPLICATE'; originalFileName: string; message: string }
  | { status: 'FAILED'; originalFileName: string; error: string; retryable: boolean };

@Injectable({ providedIn: 'root' })
export class UploadService {
  private readonly http = inject(HttpClient);

  getConfig(): Observable<UploadConfig> {
    return this.http.get<UploadConfig>('/api/config');
  }

  upload(file: File): Observable<HttpEvent<{ results: UploadResult[] }>> {
    const body = new FormData();
    body.append('files', file, file.name);
    return this.http.post<{ results: UploadResult[] }>('/api/statements/upload', body, {
      observe: 'events',
      reportProgress: true
    });
  }

  getStatements(): Observable<{ statements: UploadedStatement[] }> {
    return this.http.get<{ statements: UploadedStatement[] }>('/api/statements');
  }
}
