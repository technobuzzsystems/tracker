import { Routes } from '@angular/router';
import { roleGuard } from '../../core/guards/role.guard';
import { DmsDashboard } from './dms-dashboard/dms-dashboard';
import { DocumentTypes } from './document-types/document-types';
import { EmployeeDocuments } from './employee-documents/employee-documents';
import { MyDocuments } from './my-documents/my-documents';
import { DmsReports } from './dms-reports/dms-reports';
import { DocumentTemplates } from './document-templates/document-templates';
import { GenerateDocument } from './generate-document/generate-document';

const DMS_ADMIN_ROLES = [
  'SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'ADMIN', 'HR',
  'Super Admin', 'Company Admin', 'Branch Admin', 'Admin'
];

export const dmsRoutes: Routes = [
  // ESS + Admin: dashboard redirects employees to my-documents
  { path: '', component: DmsDashboard },
  { path: 'dashboard', component: DmsDashboard },

  // ESS employee documents
  { path: 'my-documents', component: MyDocuments },

  // Admin-only DMS screens
  {
    path: 'document-types',
    canActivate: [roleGuard],
    data: { roles: DMS_ADMIN_ROLES },
    component: DocumentTypes
  },
  {
    path: 'document-templates',
    canActivate: [roleGuard],
    data: { roles: DMS_ADMIN_ROLES },
    component: DocumentTemplates
  },
  {
    path: 'generate-document',
    canActivate: [roleGuard],
    data: { roles: DMS_ADMIN_ROLES },
    component: GenerateDocument
  },
  {
    path: 'employee-documents',
    canActivate: [roleGuard],
    data: { roles: DMS_ADMIN_ROLES },
    component: EmployeeDocuments
  },
  {
    path: 'reports',
    canActivate: [roleGuard],
    data: { roles: DMS_ADMIN_ROLES },
    component: DmsReports
  },
];
