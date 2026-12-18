const { normalizeRole } = require('../../utils/roleUtils');

/**
 * Returns role-based permissions array for normalized roles.
 * @param {string} role Raw or normalized user role
 * @returns {Array<string>} Array of permission flags
 */
function getRolePermissions(role) {
  const normRole = normalizeRole(role);
  switch (normRole) {
    case 'SUPER_ADMIN':
    case 'SUPERADMIN':
      return ['*'];
    case 'COMPANY_ADMIN':
    case 'ADMIN':
      return [
        'company:read', 'company:write',
        'payroll:read', 'payroll:write',
        'employee:read', 'employee:write',
        'leave:read', 'leave:write',
        'attendance:read', 'attendance:write',
        'loan:read', 'reports:read',
        'self:read', 'payslip:read_self', 'leave:read_self', 'attendance:read_self', 'loan:read_self'
      ];
    case 'BRANCH_ADMIN':
      return [
        'branch:read', 'branch:write',
        'employee:read', 'employee:write',
        'leave:read', 'leave:write',
        'attendance:read', 'attendance:write',
        'loan:read',
        'self:read', 'payslip:read_self', 'leave:read_self', 'attendance:read_self', 'loan:read_self'
      ];
    case 'HR':
      return [
        'employee:read', 'employee:write',
        'leave:read', 'leave:write',
        'attendance:read', 'attendance:write',
        'payroll:read', 'reports:read',
        'self:read', 'payslip:read_self', 'leave:read_self', 'attendance:read_self', 'loan:read_self'
      ];
    case 'EMPLOYEE':
      return [
        'self:read', 'payslip:read_self', 'leave:read_self', 'attendance:read_self', 'loan:read_self'
      ];
    default:
      return [];
  }
}

/**
 * Constructs an immutable SecurityContext object strictly from authenticated req.user.
 *
 * CRITICAL SECURITY PRINCIPLES:
 * 1. Backend-Authoritative: Derived EXCLUSIVELY from authenticated backend context (req.user).
 * 2. Immutable: Wrapped in Object.freeze to prevent runtime tampering by LLM or application code.
 * 3. Null Preservation: If employeeId is null/undefined, it MUST remain null (no inference/fake IDs).
 *
 * @param {Object} user Authenticated req.user object from authMiddleware.protect
 * @returns {Readonly<SecurityContext>} Frozen security context object
 */
function createSecurityContext(user) {
  if (!user || typeof user !== 'object') {
    throw new Error('SecurityContext creation failed: Invalid or missing authenticated user object');
  }

  const role = normalizeRole(user.role);
  const permissions = Object.freeze(getRolePermissions(role));

  const securityContext = Object.freeze({
    userId: user.id,
    role: role,
    companyId: user.company_id || null,
    branchId: user.branch_id || null,
    employeeId: user.employee_id || null,
    permissions: permissions
  });

  return securityContext;
}

module.exports = {
  createSecurityContext,
  getRolePermissions
};
