import { Component } from '@angular/core';
import { MatToolbarModule } from '@angular/material/toolbar';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [MatToolbarModule, MatButtonModule, RouterLink, RouterLinkActive, RouterOutlet],
  template: `
    <mat-toolbar color="primary" class="app-toolbar">
      <span class="brand">Statement Analyzer</span>
      <nav aria-label="Main navigation">
        <a mat-button routerLink="/upload" routerLinkActive="active-link">Upload statements</a>
        <a mat-button routerLink="/transactions" routerLinkActive="active-link">Transactions</a>
      </nav>
    </mat-toolbar>
    <main><router-outlet></router-outlet></main>
  `
})
export class AppComponent {}
