import { provideCharts, withDefaultRegisterables } from 'ng2-charts';
import { Routes } from '@angular/router';

export const dashboardRoutes: Routes = [
  {
    path: '',
    providers: [provideCharts(withDefaultRegisterables())],
    loadComponent: () =>
      import('./pages/dashboard/dashboard.component').then(m => m.DashboardComponent),
    title: 'Dashboard – Enterprise Payroll'
  }
];

