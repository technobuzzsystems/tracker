import { Routes } from '@angular/router';

export const attendanceRoutes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./pages/attendance-list/attendance-list.component').then(
        m => m.AttendanceListComponent
      ),
    title: 'Attendance – Enterprise Payroll'
  },
  {
    path: 'policy',
    loadComponent: () =>
      import('./pages/attendance-policy/attendance-policy.component').then(
        m => m.AttendancePolicyComponent
      ),
    title: 'Attendance Policy – Enterprise Payroll'
  },
  {
    path: 'monthly-summary',
    loadComponent: () =>
      import('./pages/attendance-monthly-summary/attendance-monthly-summary.component').then(
        m => m.AttendanceMonthlySummaryComponent
      ),
    title: 'Monthly Attendance Summary – Enterprise Payroll'
  },
  {
    path: 'overtime',
    loadComponent: () =>
      import('../overtime/pages/overtime-requests/overtime-requests').then(
        m => m.OvertimeRequestsComponent
      ),
    title: 'Overtime Requests – Enterprise Payroll'
  },
  {
    path: 'comp-off',
    loadComponent: () =>
      import('../comp-off/pages/comp-off-requests/comp-off-requests').then(
        m => m.CompOffRequestsComponent
      ),
    title: 'Comp-Off Requests – Enterprise Payroll'
  },
  {
    path: 'face-kiosk',
    loadComponent: () =>
      import('./pages/face-attendance-kiosk/face-attendance-kiosk.component').then(
        m => m.FaceAttendanceKioskComponent
      ),
    title: 'Face & Geo Attendance Hub – Enterprise Payroll'
  },
  {
    path: 'work-location',
    loadComponent: () =>
      import('./pages/work-location/work-location.component').then(
        m => m.WorkLocationComponent
      ),
    title: 'Work Location Photos & GPS – Enterprise Payroll'
  },
  {
    path: 'work-area-tracking',
    loadComponent: () =>
      import('./pages/work-area-tracking/admin-work-area-tracking.component').then(
        m => m.AdminWorkAreaTrackingComponent
      ),
    title: 'Work Area Tracking & Routes – Enterprise Payroll'
  }
];
