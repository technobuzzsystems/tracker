import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    redirectTo: 'epfo',
    pathMatch: 'full'
  },
  {
    path: 'epfo',
    loadComponent: () => import('./epfo/epfo.component').then(m => m.EpfoComponent),
    title: 'EPFO Compliance – Enterprise Payroll'
  }
];
