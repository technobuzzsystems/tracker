import { Routes } from '@angular/router';

export const designationRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/designation-list/designation-list.component').then(m => m.DesignationListComponent),
    title: 'Designations – Enterprise Payroll'
  },
  {
    path: 'add',
    loadComponent: () => import('./pages/designation-add/designation-add.component').then(m => m.DesignationAddComponent),
    title: 'Add Designation – Enterprise Payroll'
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./pages/designation-edit/designation-edit.component').then(m => m.DesignationEditComponent),
    title: 'Edit Designation – Enterprise Payroll'
  },
  {
    path: ':id',
    loadComponent: () => import('./pages/designation-view/designation-view.component').then(m => m.DesignationViewComponent),
    title: 'Designation Details – Enterprise Payroll'
  }
];
