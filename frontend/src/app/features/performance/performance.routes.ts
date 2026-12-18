import { Routes } from '@angular/router';
import { PerformanceDashboardComponent } from './performance-dashboard/performance-dashboard.component';
import { authGuard } from '../../core/guards/auth.guard';

export const performanceRoutes: Routes = [
  { path: '', component: PerformanceDashboardComponent, canActivate: [authGuard] }
];
