import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatDatepickerModule } from '@angular/material/datepicker';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatIconModule } from '@angular/material/icon';
import { MatNativeDateModule } from '@angular/material/core';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSelectModule } from '@angular/material/select';
import { MatSortModule, Sort } from '@angular/material/sort';
import { MatTableModule } from '@angular/material/table';
import { TransactionFilterOptions, TransactionRow, TransactionSearchService } from './transaction-search.service';

@Component({
  selector: 'app-transaction-search',
  standalone: true,
  imports: [
    DatePipe, DecimalPipe, ReactiveFormsModule, MatButtonModule, MatCardModule, MatCheckboxModule,
    MatDatepickerModule, MatFormFieldModule, MatIconModule, MatInputModule, MatNativeDateModule, MatPaginatorModule,
    MatProgressBarModule, MatSelectModule, MatSortModule, MatTableModule
  ],
  template: `
    <section class="page-heading">
      <div><p class="eyebrow">TRANSACTIONS</p><h1>Search transactions</h1>
        <p class="subheading">Search descriptions, merchants, categories, and known merchant aliases.</p></div>
    </section>

    <mat-card class="search-card">
      <form [formGroup]="filtersForm" (ngSubmit)="search(true)">
        <div class="search-line">
          <mat-form-field appearance="outline" class="query-field">
            <mat-label>Keywords</mat-label>
            <input matInput formControlName="q" placeholder="petroleum, HPCL, Amazon, electricity">
          </mat-form-field>
          <button mat-flat-button color="primary" type="submit" [disabled]="loading">Search</button>
          <button mat-button type="button" (click)="clearFilters()">Clear filters</button>
        </div>
        <div class="filter-grid">
          <mat-form-field appearance="outline">
            <mat-label>From date</mat-label>
            <input matInput [matDatepicker]="startPicker" formControlName="startDate">
            <mat-datepicker-toggle matIconSuffix [for]="startPicker"></mat-datepicker-toggle>
            <mat-datepicker #startPicker></mat-datepicker>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>To date</mat-label>
            <input matInput [matDatepicker]="endPicker" formControlName="endDate">
            <mat-datepicker-toggle matIconSuffix [for]="endPicker"></mat-datepicker-toggle>
            <mat-datepicker #endPicker></mat-datepicker>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Bank</mat-label>
            <mat-select formControlName="bankName"><mat-option value="">All banks</mat-option>
              @for (bank of options.banks; track bank) { <mat-option [value]="bank">{{ bank }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Card / account</mat-label>
            <mat-select formControlName="accountLastFour"><mat-option value="">All accounts</mat-option>
              @for (account of options.accounts; track account) { <mat-option [value]="account">•••• {{ account }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Category</mat-label>
            <mat-select formControlName="category"><mat-option value="">All categories</mat-option>
              @for (category of options.categories; track category) { <mat-option [value]="category">{{ category.replace('_', ' ') }}</mat-option> }
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline">
            <mat-label>Debit / credit</mat-label>
            <mat-select formControlName="transactionType">
              <mat-option value="">Both</mat-option><mat-option value="DEBIT">Debit</mat-option><mat-option value="CREDIT">Credit</mat-option>
            </mat-select>
          </mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Minimum amount</mat-label><input matInput type="number" min="0" step="0.01" formControlName="minAmount"></mat-form-field>
          <mat-form-field appearance="outline"><mat-label>Maximum amount</mat-label><input matInput type="number" min="0" step="0.01" formControlName="maxAmount"></mat-form-field>
        </div>
      </form>
    </mat-card>

    @if (loading) { <mat-progress-bar mode="indeterminate"></mat-progress-bar> }
    @if (error) { <mat-card class="error-card">{{ error }}</mat-card> }

    <section class="totals-grid">
      <mat-card><span>Matching transactions</span><strong>{{ totalRecords | number }}</strong></mat-card>
      <mat-card><span>Total debits</span><strong>₹{{ totals.debit | number:'1.2-2' }}</strong></mat-card>
      <mat-card><span>Total credits</span><strong>₹{{ totals.credit | number:'1.2-2' }}</strong></mat-card>
      <mat-card><span>Total expenditure</span><strong>₹{{ totals.expenditure | number:'1.2-2' }}</strong></mat-card>
    </section>

    <mat-card class="results-card">
      <div class="results-heading"><div><h2>Results</h2><p>{{ activeFilterSummary }}</p></div>
        <div class="export-actions">
          @if (selectedIds.size) {
            <span>{{ selectedIds.size }} selected</span>
            <button mat-stroked-button type="button" [disabled]="exporting" (click)="exportSelected()">Export selected</button>
            <button mat-button type="button" [disabled]="exporting" (click)="clearSelection()">Clear selection</button>
          }
          <button mat-flat-button color="primary" type="button" [disabled]="!totalRecords || exporting" (click)="exportFiltered()">
            {{ exporting === 'filtered' ? 'Preparing…' : 'Export filtered results' }}
          </button>
        </div>
      </div>
      @if (exportError) { <p class="export-error" role="alert">{{ exportError }}</p> }
      <div class="table-wrap">
        <table mat-table [dataSource]="rows" matSort [matSortActive]="sortBy" [matSortDirection]="sortOrder" (matSortChange)="changeSort($event)">
          <ng-container matColumnDef="select">
            <th mat-header-cell *matHeaderCellDef><mat-checkbox [checked]="allPageSelected" [indeterminate]="somePageSelected" aria-label="Select all current page" (change)="togglePage($event.checked)"></mat-checkbox></th>
            <td mat-cell *matCellDef="let row"><mat-checkbox [checked]="selectedIds.has(row.id)" [attr.aria-label]="'Select ' + row.description" (change)="toggleRow(row, $event.checked)"></mat-checkbox></td>
          </ng-container>
          <ng-container matColumnDef="transactionDate"><th mat-header-cell *matHeaderCellDef mat-sort-header>Transaction date</th><td mat-cell *matCellDef="let row">{{ row.transactionDate | date:'dd MMM yyyy' }}</td></ng-container>
          <ng-container matColumnDef="postingDate"><th mat-header-cell *matHeaderCellDef>Posting date</th><td mat-cell *matCellDef="let row">{{ row.postingDate ? (row.postingDate | date:'dd MMM yyyy') : '—' }}</td></ng-container>
          <ng-container matColumnDef="description"><th mat-header-cell *matHeaderCellDef>Description</th><td mat-cell *matCellDef="let row" class="description-cell">{{ row.description }}</td></ng-container>
          <ng-container matColumnDef="merchantName"><th mat-header-cell *matHeaderCellDef mat-sort-header>Merchant</th><td mat-cell *matCellDef="let row">{{ row.merchantName ?? '—' }}</td></ng-container>
          <ng-container matColumnDef="category"><th mat-header-cell *matHeaderCellDef>Category</th><td mat-cell *matCellDef="let row"><span class="category-pill">{{ row.category.replace('_', ' ') }}</span></td></ng-container>
          <ng-container matColumnDef="bankName"><th mat-header-cell *matHeaderCellDef>Bank / account</th><td mat-cell *matCellDef="let row">{{ row.bankName ?? '—' }}<small>{{ row.accountLastFour ? '•••• ' + row.accountLastFour : '' }}</small></td></ng-container>
          <ng-container matColumnDef="debitAmount"><th mat-header-cell *matHeaderCellDef>Debit</th><td mat-cell *matCellDef="let row">{{ row.debitAmount !== null ? (row.debitAmount | number:'1.2-2') : '—' }}</td></ng-container>
          <ng-container matColumnDef="creditAmount"><th mat-header-cell *matHeaderCellDef>Credit</th><td mat-cell *matCellDef="let row">{{ row.creditAmount !== null ? (row.creditAmount | number:'1.2-2') : '—' }}</td></ng-container>
          <ng-container matColumnDef="amount"><th mat-header-cell *matHeaderCellDef mat-sort-header>Amount</th><td mat-cell *matCellDef="let row">{{ row.amount | number:'1.2-2' }} {{ row.currency }}</td></ng-container>
          <ng-container matColumnDef="isVerified"><th mat-header-cell *matHeaderCellDef>Verified</th><td mat-cell *matCellDef="let row">{{ row.isVerified ? 'Verified' : 'Review' }}</td></ng-container>
          <tr mat-header-row *matHeaderRowDef="displayedColumns"></tr>
          <tr mat-row *matRowDef="let row; columns: displayedColumns"></tr>
          <tr class="mat-mdc-row" *matNoDataRow><td class="mat-mdc-cell empty-cell" [attr.colspan]="displayedColumns.length">{{ loading ? 'Searching…' : 'No transactions match these filters.' }}</td></tr>
        </table>
      </div>
      <mat-paginator [length]="totalRecords" [pageIndex]="page - 1" [pageSize]="pageSize" [pageSizeOptions]="[10, 25, 50, 100]" (page)="changePage($event)"></mat-paginator>
    </mat-card>
  `
})
export class TransactionSearchComponent {
  private readonly formBuilder = inject(FormBuilder);
  private readonly service = inject(TransactionSearchService);
  readonly filtersForm = this.formBuilder.group({
    q: [''], startDate: [null as Date | null], endDate: [null as Date | null], bankName: [''],
    accountLastFour: [''], category: [''], transactionType: [''], minAmount: [null as number | null], maxAmount: [null as number | null]
  });
  readonly displayedColumns = ['select', 'transactionDate', 'postingDate', 'description', 'merchantName', 'category', 'bankName', 'debitAmount', 'creditAmount', 'amount', 'isVerified'];
  options: TransactionFilterOptions = { banks: [], accounts: [], categories: [] };
  rows: TransactionRow[] = [];
  totals = { debit: 0, credit: 0, expenditure: 0 };
  totalRecords = 0;
  page = 1;
  pageSize = 25;
  sortBy = 'transactionDate';
  sortOrder: 'asc' | 'desc' = 'desc';
  selectedIds = new Set<string>();
  loading = false;
  error = '';
  exporting: 'filtered' | 'selected' | null = null;
  exportError = '';

  constructor() {
    this.service.getFilterOptions().subscribe({ next: (options) => this.options = options });
    this.search();
  }

  get allPageSelected(): boolean { return this.rows.length > 0 && this.rows.every((row) => this.selectedIds.has(row.id)); }
  get somePageSelected(): boolean { return this.rows.some((row) => this.selectedIds.has(row.id)) && !this.allPageSelected; }
  get activeFilterSummary(): string {
    const value = this.filtersForm.getRawValue();
    const filters = [
      value.q ? `Keywords: ${value.q}` : '',
      value.startDate ? `From: ${this.isoDate(value.startDate)}` : '',
      value.endDate ? `To: ${this.isoDate(value.endDate)}` : '',
      value.bankName ? `Bank: ${value.bankName}` : '',
      value.accountLastFour ? `Account: •••• ${value.accountLastFour}` : '',
      value.category ? `Category: ${value.category}` : '',
      value.transactionType ? value.transactionType : '',
      value.minAmount !== null ? `Min: ${value.minAmount}` : '',
      value.maxAmount !== null ? `Max: ${value.maxAmount}` : ''
    ].filter(Boolean);
    return filters.length ? filters.join(' · ') : 'All transactions';
  }

  search(resetPage = false): void {
    if (resetPage) this.page = 1;
    const value = this.filtersForm.getRawValue();
    const params: Record<string, string | number | undefined> = {
      q: value.q?.trim() || undefined,
      startDate: value.startDate ? this.isoDate(value.startDate) : undefined,
      endDate: value.endDate ? this.isoDate(value.endDate) : undefined,
      bankName: value.bankName || undefined,
      accountLastFour: value.accountLastFour || undefined,
      category: value.category || undefined,
      transactionType: value.transactionType || undefined,
      minAmount: value.minAmount ?? undefined,
      maxAmount: value.maxAmount ?? undefined,
      page: this.page,
      pageSize: this.pageSize,
      sortBy: this.sortBy,
      sortOrder: this.sortOrder
    };
    this.loading = true;
    this.error = '';
    this.service.search(params).subscribe({
      next: (result) => { this.rows = result.transactions; this.totalRecords = result.pagination.totalRecords; this.totals = result.totals; this.loading = false; },
      error: (error) => { this.error = error.error?.error?.message ?? 'Could not search transactions.'; this.rows = []; this.totalRecords = 0; this.totals = { debit: 0, credit: 0, expenditure: 0 }; this.loading = false; }
    });
  }

  clearFilters(): void {
    this.filtersForm.reset({ q: '', startDate: null, endDate: null, bankName: '', accountLastFour: '', category: '', transactionType: '', minAmount: null, maxAmount: null });
    this.selectedIds.clear();
    this.search(true);
  }

  changePage(event: PageEvent): void { this.page = event.pageIndex + 1; this.pageSize = event.pageSize; this.search(); }
  changeSort(event: Sort): void {
    if (!event.direction) return;
    this.sortBy = event.active;
    this.sortOrder = event.direction;
    this.page = 1;
    this.search();
  }

  toggleRow(row: TransactionRow, checked: boolean): void {
    if (checked) this.selectedIds.add(row.id); else this.selectedIds.delete(row.id);
  }
  togglePage(checked: boolean): void {
    for (const row of this.rows) checked ? this.selectedIds.add(row.id) : this.selectedIds.delete(row.id);
  }

  clearSelection(): void { this.selectedIds.clear(); }

  exportFiltered(): void {
    const value = this.filtersForm.getRawValue();
    const filters: Record<string, string | number | undefined> = {
      q: value.q?.trim() || undefined,
      startDate: value.startDate ? this.isoDate(value.startDate) : undefined,
      endDate: value.endDate ? this.isoDate(value.endDate) : undefined,
      bankName: value.bankName || undefined,
      accountLastFour: value.accountLastFour || undefined,
      category: value.category || undefined,
      transactionType: value.transactionType || undefined,
      minAmount: value.minAmount ?? undefined,
      maxAmount: value.maxAmount ?? undefined,
      sortBy: this.sortBy,
      sortOrder: this.sortOrder
    };
    this.downloadExport({ mode: 'filtered', filters });
  }

  exportSelected(): void {
    this.downloadExport({ mode: 'selected', selectedIds: [...this.selectedIds] });
  }

  private downloadExport(request: { mode: 'filtered' | 'selected'; filters?: Record<string, string | number | undefined>; selectedIds?: string[] }): void {
    this.exporting = request.mode;
    this.exportError = '';
    this.service.export(request).subscribe({
      next: (response) => {
        if (!response.body) {
          this.exportError = 'The export file was empty.';
          this.exporting = null;
          return;
        }
        const disposition = response.headers.get('Content-Disposition') ?? '';
        const filename = disposition.match(/filename="?([^";]+)"?/i)?.[1] ?? 'Transactions.xlsx';
        const link = document.createElement('a');
        const url = URL.createObjectURL(response.body);
        link.href = url;
        link.download = filename;
        link.click();
        URL.revokeObjectURL(url);
        this.exporting = null;
      },
      error: (error) => {
        this.exportError = error.error instanceof Blob
          ? 'The export could not be created. Narrow the filters and try again.'
          : error.error?.error?.message ?? 'The export could not be created.';
        this.exporting = null;
      }
    });
  }

  private isoDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}
