import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { AsyncPipe } from '@angular/common';
import { Observable, catchError, map, of, startWith } from 'rxjs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatCardModule } from '@angular/material/card';

interface HealthResponse {
  status: string;
  database: string;
  timestamp: string;
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AsyncPipe, MatToolbarModule, MatCardModule],
  template: `
    <mat-toolbar color="primary"><span>Statement Analyzer</span></mat-toolbar>
    <main>
      <mat-card>
        <mat-card-header><mat-card-title>Application foundation</mat-card-title></mat-card-header>
        <mat-card-content>
          @if (health$ | async; as health) {
            <p>API: <strong>{{ health.api }}</strong></p>
            <p>Database: <strong>{{ health.database }}</strong></p>
          }
        </mat-card-content>
      </mat-card>
    </main>
  `
})
export class AppComponent {
  private readonly http = inject(HttpClient);

  readonly health$: Observable<{ api: string; database: string }> = this.http
    .get<HealthResponse>('/api/health')
    .pipe(
      map((health) => ({ api: health.status, database: health.database })),
      catchError(() => of({ api: 'unavailable', database: 'unavailable' })),
      startWith({ api: 'checking', database: 'checking' })
    );
}
