import { Routes } from '@angular/router';

export const trackerPortalRoutes: Routes = [
  {
    path: '',
    redirectTo: 'dashboard',
    pathMatch: 'full'
  },
  {
    path: 'attendance-review',
    loadComponent: () => import('./pages/tracker-integrity.component').then(m => m.TrackerIntegrityComponent),
    title: 'Attendance Review'
  },
  {
    path: 'operations',
    loadComponent: () =>
      import('./pages/tracker-operations-page.component').then((m) => m.TrackerOperationsPageComponent),
    title: 'Operations Control Center – Siddhivinayak Group'
  },
  {
    path: 'dashboard',
    loadComponent: () =>
      import('./pages/tracker-dashboard.component').then((m) => m.TrackerDashboardComponent),
    title: 'Tracking Dashboard – Tracker Portal'
  },
  {
    path: 'live-map',
    loadComponent: () =>
      import('./pages/tracker-live-map.component').then((m) => m.TrackerLiveMapPageComponent),
    title: 'Live Monitor & Map – Tracker Portal'
  },
  {
    path: 'routes',
    loadComponent: () =>
      import('./pages/tracker-routes-page.component').then((m) => m.TrackerRoutesPageComponent),
    title: 'Assign Routes – Tracker Portal'
  },
  {
    path: 'rides',
    redirectTo: 'dashboard',
    pathMatch: 'full'
  },
  {
    path: 'reports',
    loadComponent: () =>
      import('./pages/tracker-reports-page.component').then((m) => m.TrackerReportsPageComponent),
    title: 'Rides & Route Time Reports – Tracker Portal'
  },
  {
    path: 'shortcuts',
    loadComponent: () =>
      import('./pages/tracker-shortcuts-page.component').then((m) => m.TrackerShortcutsPageComponent),
    title: 'Route Shortcuts – Tracker Portal'
  },
  {
    path: 'devices',
    loadComponent: () =>
      import('./pages/tracker-devices-page.component').then((m) => m.TrackerDevicesPageComponent),
    title: 'Device Change Alerts – Tracker Portal'
  },
  {
    path: 'accounts',
    loadComponent: () =>
      import('./pages/tracker-accounts-page.component').then((m) => m.TrackerAccountsPageComponent),
    title: 'Field Logins & Access Control – Tracker Portal'
  }
];
