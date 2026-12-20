import { NavigationItem } from '../models/navigation.model';

/**
 * Application-wide navigation configuration.
 *
 * Rules:
 *  - This file owns the navigation structure. Components consume it; they do not define it.
 *  - The `allowedRoles` array is the only gate for role-based filtering.
 *    An empty array or omitted field = visible to all authenticated users.
 *  - `badge` values are static defaults. A future NavigationService can merge
 *    live counts (e.g. pending approvals) on top of this configuration.
 *  - `children` is reserved for nested-menu support (not yet rendered).
 *
 * Future extensibility:
 *  - Feature flags  → add an optional `featureFlag?: string` field to NavigationItem
 *  - Multi-tenant   → inject a tenant config that overrides or extends this array
 *  - Dynamic routes → a NavigationService can patch `route` at runtime
 */
export const APP_NAVIGATION: NavigationItem[] = [
  {
    id: 'live-tracking',
    label: 'Live Tracking',
    icon: 'my_location',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR', 'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'],
    children: [
      {
        id: 'tracker-monitor',
        label: 'Live Monitor & Map',
        icon: 'map',
        route: '/attendance/work-area-tracking',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR', 'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'],
      },
      {
        id: 'tracker-routes',
        label: 'Assign Routes',
        icon: 'alt_route',
        route: '/tracking/routes',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR', 'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'],
      },
      {
        id: 'tracker-reports',
        label: 'Tracking Reports & Excel',
        icon: 'assessment',
        route: '/tracking/reports',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR', 'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'],
      },
      {
        id: 'tracker-shortcuts',
        label: 'Route Shortcuts',
        icon: 'fork_right',
        route: '/tracking/shortcuts',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR', 'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'],
      },
      {
        id: 'tracker-devices',
        label: 'Device Change Alerts',
        icon: 'phonelink_lock',
        route: '/tracking/devices',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR', 'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'],
      },
      {
        id: 'tracker-accounts',
        label: 'Field Logins & Punch',
        icon: 'manage_accounts',
        route: '/tracking/accounts',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR', 'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'],
      },
    ],
  },
  {
    id: 'org-management',
    label: 'Organization',
    icon: 'business',
    children: [
      {
        id: 'companies',
        label: 'Companies',
        icon: 'apartment',
        route: '/companies',
        allowedRoles: ['Super Admin', 'Company Admin', 'Admin', 'SUPER_ADMIN', 'COMPANY_ADMIN'],
      },
      {
        id: 'branches',
        label: 'Branches',
        icon: 'store',
        route: '/branches',
        allowedRoles: ['Super Admin', 'Company Admin', 'Admin', 'SUPER_ADMIN', 'COMPANY_ADMIN'],
      },
      {
        id: 'departments',
        label: 'Departments',
        icon: 'domain',
        route: '/departments',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'],
      },
      {
        id: 'designations',
        label: 'Designations',
        icon: 'badge',
        route: '/designations',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'],
      }
    ]
  },
  {
    id: 'employee-management',
    label: 'Employees',
    icon: 'people',
    children: [
      {
        id: 'employees',
        label: 'Employees Directory',
        icon: 'group',
        route: '/employees',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'],
      },
      {
        id: 'performance',
        label: 'Performance',
        icon: 'trending_up',
        route: '/performance',
        allowedRoles: [], // Accessible to all, UI changes based on role
      }
    ]
  },
  {
    id: 'attendance-leave',
    label: 'Attendance & Leave',
    icon: 'event_available',
    children: [
      {
        id: 'attendance',
        label: 'Attendance',
        icon: 'access_time',
        route: '/attendance',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'EMPLOYEE', 'Employee', 'employee'],
      },
      {
        id: 'face-kiosk',
        label: 'Face & Geo Kiosk',
        icon: 'face_retouching_natural',
        route: '/attendance/face-kiosk',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'Super Admin', 'Company Admin', 'Branch Admin'],
      },
      {
        id: 'work-location-admin',
        label: 'Work Location',
        icon: 'add_a_photo',
        route: '/work-location',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'Super Admin', 'Company Admin', 'Branch Admin'],
      },
      {
        id: 'leave',
        label: 'Leave Management',
        icon: 'event_busy',
        route: '/leave',
        allowedRoles: [], // All roles
      },
      {
        id: 'shifts',
        label: 'Shift Management',
        icon: 'schedule',
        route: '/shifts',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'Admin', 'HR',
                       'Super Admin', 'Company Admin', 'Branch Admin', 'admin', 'hr'],
      },
      {
        id: 'overtime',
        label: 'Overtime',
        icon: 'more_time',
        route: '/attendance/overtime',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'],
      },
      {
        id: 'comp-off',
        label: 'Comp-Off',
        icon: 'event_available',
        route: '/attendance/comp-off',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'],
      },
      {
        id: 'monthly-summary',
        label: 'Monthly Summary',
        icon: 'summarize',
        route: '/attendance/monthly-summary',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN'],
      },
      {
        id: 'attendance-policy',
        label: 'Company Policies',
        icon: 'policy',
        route: '/attendance/policy',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'Super Admin', 'Company Admin'],
      }
    ]
  },
  {
    id: 'payroll-finance',
    label: 'Payroll & Finance',
    icon: 'payments',
    children: [
      {
        id: 'payroll',
        label: 'Payroll',
        icon: 'payments',
        route: '/payroll',
        allowedRoles: ['admin', 'hr', 'manager', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN'],
      },
      {
        id: 'salary-components',
        label: 'Salary Components',
        icon: 'account_balance_wallet',
        route: '/salary-components',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'Company Admin'],
      },
      {
        id: 'statutory-compliance',
        label: 'Statutory Compliance',
        icon: 'gavel',
        route: '/statutory-compliance',
        allowedRoles: ['admin', 'hr', 'manager', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN'],
      },
      {
        id: 'admin-tax',
        label: 'Tax Compliance',
        icon: 'account_balance',
        route: '/admin/tax-compliance',
        allowedRoles: ['admin', 'hr', 'Admin', 'HR', 'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'Branch Admin'],
      },
      {
        id: 'admin-expenses',
        label: 'Expense Claims',
        icon: 'request_quote',
        route: '/admin/expenses',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'Super Admin', 'Company Admin', 'Branch Admin', 'Admin', 'Finance'],
      }
    ]
  },
  {
    id: 'loans-advances',
    label: 'Loans & Advances',
    icon: 'account_balance',
    children: [
      {
        id: 'loan-policies',
        label: 'Loan Policies',
        icon: 'policy',
        route: '/loans/policies',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'Admin', 'Super Admin', 'Company Admin', 'admin'],
      },
      {
        id: 'loan-approvals',
        label: 'Loan Approvals',
        icon: 'fact_check',
        route: '/loans/approvals',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'Admin', 'HR', 'Super Admin', 'Company Admin', 'Branch Admin', 'admin', 'hr'],
      }
    ]
  },
  {
    id: 'dms-group',
    label: 'Documents',
    icon: 'folder_open',
    children: [
      {
        id: 'dms',
        label: 'Document Management',
        icon: 'folder_shared',
        route: '/dms',
        allowedRoles: [
          'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR',
          'Super Admin', 'Company Admin', 'Branch Admin', 'Admin', 'admin', 'hr'
        ],
      }
    ]
  },
  {
    id: 'employee-self-service',
    label: 'Self-Service (ESS)',
    icon: 'person_outline',
    children: [
      {
        id: 'profile',
        label: 'My Profile',
        icon: 'person',
        route: '/profile',
        allowedRoles: ['EMPLOYEE', 'Employee', 'employee'],
      },
      {
        id: 'work-location-ess',
        label: 'Work Location',
        icon: 'add_a_photo',
        route: '/work-location',
        allowedRoles: ['EMPLOYEE', 'Employee', 'employee'],
      },
      {
        id: 'work-area-tracking-ess',
        label: 'Work Area Tracking',
        icon: 'my_location',
        route: '/my-work-area',
        allowedRoles: ['EMPLOYEE', 'Employee', 'employee'],
      },
      {
        id: 'my-shift',
        label: 'My Shift',
        icon: 'schedule',
        route: '/my-shift',
        allowedRoles: ['EMPLOYEE', 'Employee', 'employee'],
      },
      {
        id: 'my-leave-balances',
        label: 'My Leave Balances',
        icon: 'calendar_month',
        route: '/my-leave-balances',
        allowedRoles: ['EMPLOYEE', 'Employee', 'employee'],
      },
      {
        id: 'my-payslips',
        label: 'My Payslips',
        icon: 'receipt_long',
        route: '/my-payslips',
        allowedRoles: ['EMPLOYEE', 'Employee', 'employee'],
      },
      {
        id: 'form16',
        label: 'Tax & Form 16',
        icon: 'request_page',
        route: '/form16',
        allowedRoles: ['EMPLOYEE', 'Employee', 'employee'],
      },
      {
        id: 'apply-loan',
        label: 'Apply for Loan',
        icon: 'request_quote',
        route: '/loans/apply',
        allowedRoles: ['EMPLOYEE', 'Employee', 'employee'],
      },
      {
        id: 'my-loans',
        label: 'My Loans',
        icon: 'history',
        route: '/loans/history',
        allowedRoles: ['EMPLOYEE', 'Employee', 'employee'],
      },
      {
        id: 'my-expenses',
        label: 'My Expenses',
        icon: 'receipt',
        route: '/ess/expenses',
        allowedRoles: ['EMPLOYEE', 'Employee', 'employee'],
      },
      {
        id: 'my-documents',
        label: 'My Documents',
        icon: 'folder',
        route: '/dms/my-documents',
        allowedRoles: ['EMPLOYEE', 'Employee', 'employee'],
      }
    ]
  },
  {
    id: 'reports-audit',
    label: 'Reports & Audit',
    icon: 'bar_chart',
    children: [
      {
        id: 'analytics-reports',
        label: 'Analytics & MIS',
        icon: 'insights',
        route: '/reports',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'],
      },
      {
        id: 'audit-logs',
        label: 'Audit Logs',
        icon: 'manage_search',
        route: '/audit/dashboard',
        allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'],
      }
    ]
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: 'settings',
    route: '/settings',
    // Removed COMPANY_ADMIN related roles
    allowedRoles: ['SUPER_ADMIN', 'ADMIN', 'Super Admin', 'Admin', 'admin'],
  }
];
