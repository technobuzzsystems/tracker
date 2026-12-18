import { Routes } from '@angular/router';

export const employeeRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/employee-list/employee-list.component').then(m => m.EmployeeListComponent),
    title: 'Employees – Enterprise Payroll'
  },
  {
    path: 'add',
    loadComponent: () => import('./pages/employee-add/employee-add.component').then(m => m.EmployeeAddComponent),
    title: 'Add Employee – Enterprise Payroll'
  },
  {
    path: ':id/edit',
    loadComponent: () => import('./pages/employee-edit/employee-edit.component').then(m => m.EmployeeEditComponent),
    title: 'Edit Employee – Enterprise Payroll'
  },
  {
    path: ':id',
    loadComponent: () => import('./pages/employee-view/employee-view.component').then(m => m.EmployeeViewComponent),
    title: 'Employee Details – Enterprise Payroll'
  }
];
