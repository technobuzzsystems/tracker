import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/role.guard';

const ADMIN_ROLES = [
  'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR',
  'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'
];
const POLICY_ROLES = [
  'SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN',
  'Super Admin', 'Company Admin', 'Admin'
];

export const loansRoutes: Routes = [
  {
    path: '',
    redirectTo: 'history',
    pathMatch: 'full'
  },
  {
    path: 'policies',
    canActivate: [roleGuard],
    data: { roles: POLICY_ROLES },
    loadComponent: () => import('./components/loan-policies/loan-policies.component').then(m => m.LoanPoliciesComponent),
    title: 'Loan Policies'
  },
  {
    path: 'apply',
    loadComponent: () => import('./components/loan-application/loan-application.component').then(m => m.LoanApplicationComponent),
    title: 'Apply for Loan'
  },
  {
    path: 'approvals',
    canActivate: [roleGuard],
    data: { roles: ADMIN_ROLES },
    loadComponent: () => import('./components/loan-approvals/loan-approvals.component').then(m => m.LoanApprovalsComponent),
    title: 'Loan Approvals'
  },
  {
    path: 'history',
    loadComponent: () => import('./components/loan-history/loan-history.component').then(m => m.LoanHistoryComponent),
    title: 'Loan History'
  }
];
