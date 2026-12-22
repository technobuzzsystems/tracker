/**
 * Normalize role names from DB / JWT into a consistent UPPER_SNAKE form.
 * Examples: "Company Admin" -> "COMPANY_ADMIN", "HR" -> "HR", "Admin" -> "ADMIN"
 */
const normalizeRole = (role) => {
  if (!role || typeof role !== 'string') return '';
  return role.trim().toUpperCase().replace(/[\s-]+/g, '_');
};

const SUPER_ADMIN_ROLES = ['SUPER_ADMIN', 'SUPERADMIN'];
const MANAGEMENT_ROLES = [
  'SUPER_ADMIN',
  'SUPERADMIN',
  'COMPANY_ADMIN',
  'BRANCH_ADMIN',
  'SUPERVISOR',
  'BRANCH_SUPERVISOR',
  'INDEPENDENT_REVIEWER',
  'INSPECTOR',
  'TRACKER_ADMIN',
  'TRACKING_ADMIN',
  'ADMIN',
  'HR',
];

const isSuperAdmin = (role) => SUPER_ADMIN_ROLES.includes(normalizeRole(role));

const isManagement = (role) => MANAGEMENT_ROLES.includes(normalizeRole(role));

const isBranchAdmin = (role) => ['BRANCH_ADMIN', 'SUPERVISOR', 'BRANCH_SUPERVISOR'].includes(normalizeRole(role));

const isCompanyAdmin = (role) => ['COMPANY_ADMIN', 'ADMIN', 'HR'].includes(normalizeRole(role));

const isTrackerAdmin = (role) => ['TRACKER_ADMIN', 'TRACKING_ADMIN'].includes(normalizeRole(role));

const isIndependentReviewer = (role) =>
  ['INDEPENDENT_REVIEWER', 'SUPER_ADMIN', 'SUPERADMIN', 'ADMIN', 'COMPANY_ADMIN', 'TRACKER_ADMIN', 'TRACKING_ADMIN'].includes(normalizeRole(role));

const isInspector = (role) =>
  ['INSPECTOR', 'SUPER_ADMIN', 'SUPERADMIN', 'ADMIN', 'COMPANY_ADMIN', 'TRACKER_ADMIN', 'TRACKING_ADMIN'].includes(normalizeRole(role));

/**
 * Build a consistent user context object from req.user
 */
const buildUserCtx = (user) => {
  if (!user) return null;
  const role = normalizeRole(user.role);
  return {
    id: user.id,
    role,
    roleName: role,
    companyId: user.company_id || null,
    company_id: user.company_id || null,
    branchId: user.branch_id || null,
    branch_id: user.branch_id || null,
    employeeId: user.employee_id || null,
    employee_id: user.employee_id || null,
  };
};

module.exports = {
  normalizeRole,
  isSuperAdmin,
  isManagement,
  isBranchAdmin,
  isCompanyAdmin,
  isTrackerAdmin,
  isIndependentReviewer,
  isInspector,
  buildUserCtx,
  MANAGEMENT_ROLES,
};
