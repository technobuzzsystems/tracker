import { Routes } from '@angular/router';
import { AuditDashboardComponent } from './audit-dashboard/audit-dashboard.component';
import { AuditListComponent } from './audit-list/audit-list.component';

export const auditRoutes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'dashboard', component: AuditDashboardComponent },
  { path: 'list', component: AuditListComponent }
];
