import { Routes } from '@angular/router';
import { ReportsDashboardComponent } from './pages/reports-dashboard/reports-dashboard.component';
import { MisReportsComponent } from './pages/mis-reports/mis-reports.component';

export const REPORTS_ROUTES: Routes = [
  { path: '', component: ReportsDashboardComponent },
  { path: 'generate', component: MisReportsComponent }
];
