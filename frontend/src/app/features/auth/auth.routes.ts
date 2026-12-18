import { Routes } from '@angular/router';

export const authRoutes: Routes = [
  {
    path: '',
    redirectTo: 'login',
    pathMatch: 'full'
  },
  {
    path: 'login',
    loadComponent: () =>
      import('./pages/login/login.component').then(m => m.LoginComponent),
    title: 'Login – Enterprise Payroll'
  },
  {
    path: 'tracker-login',
    loadComponent: () =>
      import('./pages/tracker-login/tracker-login.component').then(m => m.TrackerLoginComponent),
    title: 'Tracker Admin Login – Field & Ride Tracking'
  },
  {
    path: 'field-login',
    loadComponent: () =>
      import('./pages/field-employee-login/field-employee-login.component').then(m => m.FieldEmployeeLoginComponent),
    title: 'Field Employee Login – Punch In & Live Route Tracking'
  },
  {
    path: 'forgot-password',
    // Placeholder: component will be built in Phase 3
    loadComponent: () =>
      import('./pages/login/login.component').then(m => m.LoginComponent),
    title: 'Forgot Password – Enterprise Payroll'
  },
  {
    path: 'reset-password',
    // Placeholder: component will be built in Phase 3
    loadComponent: () =>
      import('./pages/login/login.component').then(m => m.LoginComponent),
    title: 'Reset Password – Enterprise Payroll'
  }
];

