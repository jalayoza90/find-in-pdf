import { Component } from '@angular/core';
import { MatToolbarModule } from '@angular/material/toolbar';
import { UploadPageComponent } from './features/upload/upload-page.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [MatToolbarModule, UploadPageComponent],
  template: `
    <mat-toolbar color="primary"><span>Statement Analyzer</span></mat-toolbar>
    <main><app-upload-page></app-upload-page></main>
  `
})
export class AppComponent {}
