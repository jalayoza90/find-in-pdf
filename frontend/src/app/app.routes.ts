import { Routes } from '@angular/router';
import { TransactionSearchComponent } from './features/transactions/transaction-search.component';
import { UploadPageComponent } from './features/upload/upload-page.component';

export const routes: Routes = [
  { path: 'upload', component: UploadPageComponent },
  { path: 'transactions', component: TransactionSearchComponent },
  { path: '', pathMatch: 'full', redirectTo: 'upload' },
  { path: '**', redirectTo: 'upload' }
];
