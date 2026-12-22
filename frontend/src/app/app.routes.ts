import { Routes, Router } from '@angular/router';
import { inject } from '@angular/core';
import { authGuard } from './core/guards/auth.guard';
import { roleGuard } from './core/guards/role.guard';
import { AuthService } from './core/services/auth.service';

const homeRedirectGuard = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return router.parseUrl(auth.isAuthenticated() ? auth.getHomeRouteForUser() : '/auth/field-login');
};

const ADMIN_ROLES = [
  'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR',
  'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'
];
const SUPER_COMPANY = [
  'SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN',
  'Super Admin', 'Company Admin', 'Admin'
];

export const routes: Routes = [
  // ─── Root redirect (keeps already-logged-in Admin, Supervisor & Employee on their home screen) ───
  {
    path: '',
    pathMatch: 'full',
    canActivate: [homeRedirectGuard],
    children: []
  },

  // ─── Public: Authentication ───────────────────────────────────────────────
  {
    path: 'auth',
    loadChildren: () =>
      import('./features/auth/auth.routes').then(m => m.authRoutes)
  },

  // ─── Protected: Dedicated Tracker Admin Portal (Separate Login Shell) ─────
  {
    path: 'tracker',
    loadComponent: () =>
      import('./features/tracker-portal/layout/tracker-portal-layout.component').then(
        m => m.TrackerPortalLayoutComponent
      ),
    canActivate: [authGuard, roleGuard],
    data: { roles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR', 'TRACKER_ADMIN', 'TRACKING_ADMIN', 'Tracker Admin', 'SUPERVISOR', 'Supervisor', 'INDEPENDENT_REVIEWER', 'Independent Reviewer', 'INSPECTOR', 'Inspector'] },
    loadChildren: () =>
      import('./features/tracker-portal/tracker-portal.routes').then(m => m.trackerPortalRoutes)
  },

  // ─── Protected: Dedicated Field Employee Tracking Portal (Separate Login) ─
  {
    path: 'field-tracker',
    loadComponent: () =>
      import('./features/field-employee-portal/field-employee-tracker.component').then(
        m => m.FieldEmployeeTrackerComponent
      ),
    canActivate: [authGuard, roleGuard],
    data: { roles: ['EMPLOYEE', 'Employee', 'employee', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'] },
    title: 'Field Employee Tracker – Punch In & Live Route'
  },

  // ─── Protected: Application Shell (MainLayout) ────────────────────────────
  {
    path: '',
    loadComponent: () =>
      import('./layout/main-layout/main-layout.component').then(m => m.MainLayoutComponent),
    canActivate: [authGuard],
    children: [
      {
        path: 'tracking',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadChildren: () =>
          import('./features/tracker-portal/tracker-portal.routes').then(m => m.trackerPortalRoutes)
      },
      {
        path: 'dashboard',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then(m => m.dashboardRoutes)
      },
      {
        path: 'companies',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadComponent: () =>
          import('./features/company-management/company-list/company-list').then(m => m.CompanyList)
      },
      {
        path: 'branches',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadComponent: () =>
          import('./features/branch-management/branch-list/branch-list').then(m => m.BranchList)
      },
      {
        path: 'employees',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadChildren: () =>
          import('./features/employees/employees.routes').then(m => m.employeeRoutes)
      },
      {
        path: 'departments',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadChildren: () =>
          import('./features/departments/departments.routes').then(m => m.departmentRoutes)
      },
      {
        path: 'designations',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadChildren: () =>
          import('./features/designations/designations.routes').then(m => m.designationRoutes)
      },
      {
        path: 'attendance',
        canActivate: [roleGuard],
        data: { roles: [...ADMIN_ROLES, 'EMPLOYEE', 'Employee', 'employee'] },
        loadChildren: () =>
          import('./features/attendance/attendance.routes').then(m => m.attendanceRoutes),
        title: 'Attendance – Enterprise Payroll'
      },
      {
        path: 'leave',
        loadChildren: () =>
          import('./features/leave/leave.routes').then(m => m.leaveRoutes),
        title: 'Leave Management – Enterprise Payroll'
      },
      {
        path: 'payroll',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadChildren: () =>
          import('./features/payroll/payroll.routes').then(m => m.payrollRoutes),
        title: 'Payroll – Enterprise Payroll'
      },
      {
        path: 'statutory-compliance',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadChildren: () =>
          import('./features/statutory-compliance/statutory-compliance.routes').then(m => m.routes),
        title: 'Statutory Compliance – Enterprise Payroll'
      },
      {
        // Open to all authenticated users — ESS uses /dms/my-documents;
        // admin child routes are gated inside dms.routes.ts
        path: 'dms',
        loadChildren: () =>
          import('./features/dms/dms.routes').then(m => m.dmsRoutes),
        title: 'Document Management – Enterprise Payroll'
      },
      {
        path: 'ess/expenses',
        loadChildren: () =>
          import('./features/ess/expense.routes').then(m => m.expenseRoutes),
        title: 'My Expenses – Enterprise Payroll'
      },
      {
        path: 'admin/expenses',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadChildren: () =>
          import('./features/admin/expense-management/admin-expense.routes').then(m => m.adminExpenseRoutes),
        title: 'Expense Administration – Enterprise Payroll'
      },
      {
        path: 'performance',
        loadChildren: () =>
          import('./features/performance/performance.routes').then(m => m.performanceRoutes),
        title: 'Performance – Enterprise Payroll'
      },
      {
        path: 'reports',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadChildren: () =>
          import('./features/reports/reports.routes').then(m => m.REPORTS_ROUTES),
        title: 'Analytics & MIS Reports – Enterprise Payroll'
      },
      {
        path: 'audit',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadChildren: () =>
          import('./features/audit/audit.routes').then(m => m.auditRoutes),
        title: 'Audit Logs – Enterprise Payroll'
      },
      {
        path: 'settings',
        canActivate: [roleGuard],
        data: { roles: SUPER_COMPANY },
        loadComponent: () =>
          import('./features/settings/pages/settings/settings.component').then(m => m.SettingsComponent),
        title: 'Settings – Enterprise Payroll'
      },
      {
        path: 'salary-components',
        canActivate: [roleGuard],
        data: { roles: SUPER_COMPANY },
        loadComponent: () =>
          import('./features/settings/pages/salary-components-master/salary-components-master').then(m => m.SalaryComponentsMasterComponent),
        title: 'Salary Components – Enterprise Payroll'
      },
      {
        path: 'admin/tax-compliance',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadComponent: () =>
          import('./features/tax-compliance/admin-tax-compliance.component').then(m => m.AdminTaxComplianceComponent),
        title: 'Admin Tax Compliance – Enterprise Payroll'
      },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/ess/pages/ess-profile/ess-profile.component').then(m => m.EssProfileComponent),
        title: 'My Profile – Enterprise Payroll'
      },
      {
        path: 'my-payslips',
        loadComponent: () =>
          import('./features/ess/pages/ess-payslips/ess-payslips.component').then(m => m.EssPayslipsComponent),
        title: 'My Payslips – Enterprise Payroll'
      },
      {
        path: 'my-payslips/:id',
        loadComponent: () =>
          import('./features/payroll/pages/payslip-details/payslip-details.component').then(m => m.PayslipDetailsComponent),
        title: 'Payslip Details – Enterprise Payroll'
      },
      {
        path: 'my-leave-balances',
        loadComponent: () =>
          import('./features/ess/pages/ess-leave-balances/ess-leave-balances.component').then(m => m.EssLeaveBalancesComponent),
        title: 'My Leave Balances – Enterprise Payroll'
      },
      {
        path: 'form16',
        loadComponent: () =>
          import('./features/ess/pages/form16/form16.component').then(m => m.Form16Component),
        title: 'Form 16 – Enterprise Payroll'
      },
      {
        path: 'notifications',
        loadComponent: () =>
          import('./features/ess/pages/notifications/notifications.component').then(m => m.NotificationsComponent),
        title: 'Notifications – Enterprise Payroll'
      },
      {
        path: 'loans',
        loadChildren: () =>
          import('./features/loans/loans.routes').then(m => m.loansRoutes),
        title: 'Loans & Advances – Enterprise Payroll'
      },
      {
        path: 'shifts',
        canActivate: [roleGuard],
        data: { roles: ADMIN_ROLES },
        loadChildren: () =>
          import('./features/shifts/shifts.routes').then(m => m.shiftRoutes),
        title: 'Shifts – Enterprise Payroll'
      },
      {
        path: 'my-shift',
        loadComponent: () =>
          import('./features/shifts/pages/my-shift/my-shift.component').then(m => m.MyShiftComponent),
        title: 'My Shift – Enterprise Payroll'
      },
      {
        path: 'work-location',
        loadComponent: () =>
          import('./features/attendance/pages/work-location/work-location.component').then(
            m => m.WorkLocationComponent
          ),
        title: 'Work Location Photos & GPS – Enterprise Payroll'
      },
      {
        path: 'my-work-area',
        loadComponent: () =>
          import('./features/attendance/pages/work-area-tracking/ess-work-area-tracking.component').then(
            m => m.EssWorkAreaTrackingComponent
          ),
        title: 'My Work Area Tracking – Enterprise Payroll'
      }
    ]
  },

  // ─── Wildcard: 404 ────────────────────────────────────────────────────────
  {
    path: '**',
    loadComponent: () =>
      import('./shared/components/not-found/not-found.component').then(m => m.NotFoundComponent),
    title: '404 – Page Not Found'
  }
];
