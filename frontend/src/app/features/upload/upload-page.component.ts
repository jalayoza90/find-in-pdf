import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { Component, inject } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { ExtractionResponse, UploadConfig, UploadResult, UploadedStatement, UploadService } from './upload.service';

type UploadStatus = 'Ready' | 'Uploading' | 'Uploaded' | 'Duplicate' | 'Failed';
interface UploadItem {
  file: File;
  status: UploadStatus;
  progress: number;
  message?: string;
  retryable: boolean;
}

@Component({
  selector: 'app-upload-page',
  standalone: true,
  imports: [DatePipe, DecimalPipe, MatButtonModule, MatCardModule, MatProgressBarModule],
  template: `
    <section class="page-heading">
      <div><p class="eyebrow">STATEMENTS</p><h1>Upload statements</h1>
        <p class="subheading">Add bank or credit card PDFs. Files stay in private application storage.</p></div>
    </section>

    <mat-card class="upload-card">
      <div class="drop-zone" [class.dragging]="dragging" (dragover)="onDragOver($event)"
        (dragleave)="dragging = false" (drop)="onDrop($event)">
        <div class="drop-mark">PDF</div>
        <h2>Drop PDF statements here</h2>
        <p>or choose files from your device</p>
        <button mat-flat-button color="primary" type="button" (click)="fileInput.click()">Browse PDFs</button>
        <input #fileInput hidden type="file" accept="application/pdf,.pdf" multiple (change)="onFilesSelected($event)">
        <small>PDF only · up to {{ config.maxPdfSizeMb }} MB each · {{ config.maxFilesPerUpload }} files per batch</small>
      </div>

      @if (items.length) {
        <div class="section-title"><h2>Selected files</h2><span>{{ items.length }} file(s)</span></div>
        <div class="file-list">
          @for (item of items; track item.file) {
            <div class="file-row">
              <div class="file-badge">PDF</div>
              <div class="file-details"><strong>{{ item.file.name }}</strong><span>{{ item.file.size | number }} bytes</span>
                @if (item.status === 'Uploading') { <mat-progress-bar mode="determinate" [value]="item.progress"></mat-progress-bar> }
                @if (item.message) { <span class="message" [class.error]="item.status === 'Failed'">{{ item.message }}</span> }
              </div>
              <span class="status" [class.failed]="item.status === 'Failed'" [class.done]="item.status === 'Uploaded'">{{ item.status }}</span>
              @if (item.status === 'Ready' || item.status === 'Duplicate' || (item.status === 'Failed' && !item.retryable)) { <button mat-button type="button" (click)="remove(item)">Remove</button> }
              @if (item.status === 'Failed' && item.retryable) { <button mat-button type="button" (click)="uploadOne(item)">Retry</button> }
            </div>
          }
        </div>
        <div class="actions">
          <button mat-button type="button" (click)="clearReady()">Clear ready files</button>
          <button mat-flat-button color="primary" type="button" [disabled]="uploading || !readyCount" (click)="uploadAll()">Upload {{ readyCount }} file(s)</button>
        </div>
      }
    </mat-card>

    <mat-card class="statement-card">
      <div class="section-title"><div><p class="eyebrow">LIBRARY</p><h2>Uploaded statements</h2></div>
        <button mat-button type="button" (click)="refreshStatements()">Refresh</button></div>
      @if (loadingStatements) { <mat-progress-bar mode="indeterminate"></mat-progress-bar> }
      @if (statementError) { <p class="error-text">{{ statementError }}</p> }
      @if (!loadingStatements && !statementError && !statements.length) { <p class="empty">No statements uploaded yet.</p> }
      @for (statement of statements; track statement.id) {
        <div class="statement-row"><div><strong>{{ statement.originalFileName }}</strong>
          <span>{{ statement.fileSize | number }} bytes · {{ statement.uploadedAt | date:'medium' }} · {{ statement.totalTransactions ?? 0 }} extracted</span>
          @if (statement.errorMessage) { <span class="error-text">{{ statement.errorMessage }}</span> }
        </div>
          <span class="status">{{ statement.processingStatus }}</span>
          <button mat-button type="button" [disabled]="extractingId === statement.id" (click)="extract(statement)">{{ extractingId === statement.id ? 'Extracting…' : 'Extract / retry' }}</button>
        </div>
      }
      @if (extractionError) { <p class="error-text">{{ extractionError }}</p> }
      @if (preview; as result) {
        <section class="preview">
          <div class="section-title"><div><p class="eyebrow">EXTRACTION PREVIEW</p><h2>{{ result.extraction.bankName ?? 'Unknown bank' }} · {{ result.extraction.extractionMethod }}</h2></div>
            <span>{{ result.extraction.transactions.length }} extracted · {{ result.persistence?.insertedCount ?? 0 }} newly saved</span></div>
          @if (result.extraction.warnings.length) {
            <ul class="warnings">@for (warning of result.extraction.warnings; track warning) { <li>{{ warning }}</li> }</ul>
          }
          <div class="preview-list">
            @for (transaction of result.extraction.transactions.slice(0, 20); track $index) {
              <div class="preview-row"><span>{{ transaction.transactionDate }}</span><strong>{{ transaction.description }}</strong>
                <span>{{ transaction.transactionType }} · {{ transaction.amount | number:'1.2-2' }} INR</span>
                <span [class.error-text]="transaction.needsReview">{{ transaction.needsReview ? 'Review' : 'High confidence' }} · {{ transaction.extractionConfidence | number:'1.0-2' }}</span>
              </div>
            }
          </div>
          @if (result.extraction.transactions.length > 20) { <p class="empty">Showing first 20 of {{ result.extraction.transactions.length }} extracted records.</p> }
        </section>
      }
    </mat-card>
  `
})
export class UploadPageComponent {
  private readonly service = inject(UploadService);
  config: UploadConfig = { maxPdfSizeBytes: 25 * 1024 * 1024, maxPdfSizeMb: 25, maxFilesPerUpload: 10 };
  items: UploadItem[] = [];
  statements: UploadedStatement[] = [];
  dragging = false;
  uploading = false;
  loadingStatements = false;
  statementError = '';
  extractionError = '';
  extractingId: string | null = null;
  preview: ExtractionResponse | null = null;

  constructor() {
    this.service.getConfig().subscribe({ next: (config) => this.config = config });
    this.refreshStatements();
  }

  get readyCount(): number { return this.items.filter((item) => item.status === 'Ready').length; }

  onDragOver(event: DragEvent): void { event.preventDefault(); this.dragging = true; }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging = false;
    if (event.dataTransfer?.files) this.addFiles(Array.from(event.dataTransfer.files));
  }

  onFilesSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.addFiles(Array.from(input.files ?? []));
    input.value = '';
  }

  private addFiles(files: File[]): void {
    for (const file of files) {
      const currentCount = this.items.filter((item) => item.status === 'Ready' || item.status === 'Failed').length;
      let message = '';
      if (this.items.some((item) => item.file.name === file.name && item.file.size === file.size && item.file.lastModified === file.lastModified)) continue;
      if (currentCount >= this.config.maxFilesPerUpload) message = `Select no more than ${this.config.maxFilesPerUpload} files per batch.`;
      else if (!file.name.toLowerCase().endsWith('.pdf') || (file.type && file.type.toLowerCase() !== 'application/pdf')) message = 'Choose a PDF file with a PDF MIME type.';
      else if (file.size > this.config.maxPdfSizeBytes) message = `File exceeds the ${this.config.maxPdfSizeMb} MB limit.`;

      this.items.push({ file, status: message ? 'Failed' : 'Ready', progress: 0, message: message || undefined, retryable: false });
    }
  }

  remove(item: UploadItem): void { this.items = this.items.filter((candidate) => candidate !== item); }
  clearReady(): void { this.items = this.items.filter((item) => item.status !== 'Ready'); }

  uploadAll(): void {
    this.uploading = true;
    const queue = this.items.filter((item) => item.status === 'Ready');
    this.uploadSequentially(queue, 0);
  }

  uploadOne(item: UploadItem): void {
    if (this.uploading) return;
    this.uploading = true;
    item.status = 'Ready';
    item.message = undefined;
    this.send(item, () => { this.uploading = false; });
  }

  private uploadSequentially(queue: UploadItem[], index: number): void {
    if (index >= queue.length) { this.uploading = false; return; }
    this.send(queue[index], () => this.uploadSequentially(queue, index + 1));
  }

  private send(item: UploadItem, complete: () => void): void {
    item.status = 'Uploading';
    item.progress = 0;
    item.retryable = false;
    this.service.upload(item.file).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress) item.progress = event.total ? Math.round(event.loaded / event.total * 100) : 0;
        if (event.type === HttpEventType.Response && event.body?.results[0]) {
          this.applyResult(item, event.body.results[0]);
          if (item.status === 'Uploaded') this.refreshStatements();
        }
      },
      error: (error: HttpErrorResponse) => {
        item.status = 'Failed';
        item.message = error.error?.error?.message ?? 'Upload failed. Please retry.';
        item.retryable = error.status >= 500 || error.status === 0;
        complete();
      },
      complete: () => complete()
    });
  }

  private applyResult(item: UploadItem, result: UploadResult): void {
    if (result.status === 'UPLOADED') {
      item.status = 'Uploaded';
      item.message = `Saved · ${result.statement.processingStatus}`;
    } else if (result.status === 'DUPLICATE') {
      item.status = 'Duplicate';
      item.message = result.message;
    } else {
      item.status = 'Failed';
      item.message = result.error;
      item.retryable = result.retryable;
    }
  }

  refreshStatements(): void {
    this.loadingStatements = true;
    this.statementError = '';
    this.service.getStatements().subscribe({
      next: (response) => { this.statements = response.statements; this.loadingStatements = false; },
      error: () => { this.statementError = 'Could not load uploaded statements.'; this.loadingStatements = false; }
    });
  }

  extract(statement: UploadedStatement): void {
    this.extractingId = statement.id;
    this.extractionError = '';
    this.preview = null;
    this.service.extractStatement(statement.id).subscribe({
      next: (result) => { this.preview = result; this.refreshStatements(); },
      error: (error) => { this.extractionError = error.error?.error?.message ?? 'Statement extraction failed.'; this.extractingId = null; this.refreshStatements(); },
      complete: () => { this.extractingId = null; }
    });
  }
}
