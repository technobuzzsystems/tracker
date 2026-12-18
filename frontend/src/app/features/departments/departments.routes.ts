import { Routes } from '@angular/router';

export const departmentRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/department-list/department-list.component').then(m => m.DepartmentListComponent),
    title: 'Departments – Enterprise Payroll'
  },
  {
    path: 'add',
    loadComponent: () => import('./pages/department-add/department-add.component').then(m => m.DepartmentAddComponent),
    title: 'Add Department – Enterprise Payroll'
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./pages/department-edit/department-edit.component').then(m => m.DepartmentEditComponent),
    title: 'Edit Department – Enterprise Payroll'
  },
  {
    path: ':id',
    loadComponent: () => import('./pages/department-view/department-view.component').then(m => m.DepartmentViewComponent),
    title: 'Department Details – Enterprise Payroll'
  }
];
