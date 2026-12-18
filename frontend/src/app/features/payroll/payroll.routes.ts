import { Routes } from '@angular/router';

export const payrollRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/payroll-list/payroll-list.component').then(
        m => m.PayrollListComponent
      ),
    title: 'Payroll Runs – Enterprise Payroll'
  },
  {
    path: ':id/results',
    loadComponent: () =>
      import('./pages/payroll-results/payroll-results.component').then(
        m => m.PayrollResultsComponent
      ),
    title: 'Payroll Results – Enterprise Payroll'
  },
  {
    path: 'payslips/:id',
    loadComponent: () =>
      import('./pages/payslip-details/payslip-details.component').then(
        m => m.PayslipDetailsComponent
      ),
    title: 'Payslip Details – Enterprise Payroll'
  }
];
