import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface TransactionRow {
  id: string;
  statementId: string;
  transactionDate: string;
  postingDate: string | null;
  description: string;
  merchantName: string | null;
  category: string;
  amount: number;
  debitAmount: number | null;
  creditAmount: number | null;
  currency: string;
  transactionType: 'DEBIT' | 'CREDIT';
  bankName: string | null;
  accountLastFour: string | null;
  extractionConfidence: number;
  isVerified: boolean;
}

export interface TransactionSearchResponse {
  transactions: TransactionRow[];
  pagination: { page: number; pageSize: number; totalRecords: number; totalPages: number };
  totals: { debit: number; credit: number; expenditure: number };
  filters: { q: string; category?: string; bankName?: string; accountLastFour?: string };
}

export interface TransactionFilterOptions {
  banks: string[];
  accounts: string[];
  categories: string[];
}

export type SearchParams = Record<string, string | number | undefined>;
export interface TransactionExportRequest {
  mode: 'filtered' | 'selected';
  filters?: SearchParams;
  selectedIds?: string[];
}

@Injectable({ providedIn: 'root' })
export class TransactionSearchService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = `${environment.apiBaseUrl}/transactions`;

  search(params: SearchParams): Observable<TransactionSearchResponse> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== '') httpParams = httpParams.set(key, String(value));
    }
    return this.http.get<TransactionSearchResponse>(`${this.baseUrl}/search`, { params: httpParams });
  }

  getFilterOptions(): Observable<TransactionFilterOptions> {
    return this.http.get<TransactionFilterOptions>(`${this.baseUrl}/filters`);
  }

  export(request: TransactionExportRequest): Observable<HttpResponse<Blob>> {
    return this.http.post(`${this.baseUrl}/export`, request, { observe: 'response', responseType: 'blob' });
  }
}
