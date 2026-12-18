import { Routes } from '@angular/router';

export const shiftRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/shift-list/shift-list.component').then(m => m.ShiftListComponent),
    title: 'Shift Management – Enterprise Payroll'
  },
  {
    path: 'new',
    loadComponent: () =>
      import('./pages/shift-form/shift-form.component').then(m => m.ShiftFormComponent),
    title: 'Create Shift – Enterprise Payroll'
  },
  {
    path: 'assign',
    loadComponent: () =>
      import('./pages/shift-assign/shift-assign.component').then(m => m.ShiftAssignComponent),
    title: 'Assign Shift – Enterprise Payroll'
  },
  {
    path: ':id/edit',
    loadComponent: () =>
      import('./pages/shift-form/shift-form.component').then(m => m.ShiftFormComponent),
    title: 'Edit Shift – Enterprise Payroll'
  },
];
