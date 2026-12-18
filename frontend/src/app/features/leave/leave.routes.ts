import { Routes } from '@angular/router';

export const leaveRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/leave-list/leave-list.component').then(m => m.LeaveListComponent),
    title: 'Leave Management – Enterprise Payroll'
  }
];
