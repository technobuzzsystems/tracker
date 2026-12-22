export enum Roles {
  SUPER_ADMIN = 'SUPER_ADMIN',
  COMPANY_ADMIN = 'COMPANY_ADMIN',
  BRANCH_ADMIN = 'BRANCH_ADMIN',
  TRACKER_ADMIN = 'TRACKER_ADMIN',
  SUPERVISOR = 'SUPERVISOR',
  INDEPENDENT_REVIEWER = 'INDEPENDENT_REVIEWER',
  INSPECTOR = 'INSPECTOR',
  ADMIN = 'ADMIN',
  HR = 'HR',
  EMPLOYEE = 'EMPLOYEE',
  MANAGER = 'MANAGER',
}

/** Normalize any role string to UPPER_SNAKE for comparisons */
export function normalizeRole(role: string | null | undefined): string {
  if (!role) return '';
  const norm = role.trim().toUpperCase().replace(/[\s-]+/g, '_');
  if (norm === 'SUPERVISOR') return Roles.BRANCH_ADMIN;
  return norm;
}

export const MANAGEMENT_ROLES = [
  Roles.SUPER_ADMIN,
  Roles.COMPANY_ADMIN,
  Roles.BRANCH_ADMIN,
  Roles.SUPERVISOR,
  Roles.INDEPENDENT_REVIEWER,
  Roles.INSPECTOR,
  Roles.TRACKER_ADMIN,
  Roles.ADMIN,
  Roles.HR,
  'SUPERADMIN',
];

export function isManagementRole(role: string | null | undefined): boolean {
  return MANAGEMENT_ROLES.includes(normalizeRole(role) as Roles);
}

export function isTrackerAdminRole(role: string | null | undefined): boolean {
  const n = normalizeRole(role);
  return (
    n === Roles.TRACKER_ADMIN ||
    n === 'TRACKING_ADMIN' ||
    n === Roles.SUPER_ADMIN ||
    n === Roles.COMPANY_ADMIN ||
    n === Roles.BRANCH_ADMIN ||
    n === Roles.SUPERVISOR ||
    n === Roles.INDEPENDENT_REVIEWER ||
    n === Roles.INSPECTOR ||
    n === Roles.ADMIN ||
    n === Roles.HR
  );
}

export function isSuperAdminRole(role: string | null | undefined): boolean {
  const n = normalizeRole(role);
  return n === Roles.SUPER_ADMIN || n === 'SUPERADMIN';
}

/**
 * Strict role match for sidebar / UI visibility.
 * Super Admin does NOT automatically match Employee-only menus.
 */
export function hasAnyRole(userRole: string | null | undefined, allowed: string[]): boolean {
  const normalized = normalizeRole(userRole);
  if (!normalized || !allowed?.length) return false;
  const allowedNorm = allowed.map(normalizeRole);
  return allowedNorm.includes(normalized);
}

/**
 * Route-guard helper: Super Admin may access any protected admin route.
 * Do NOT use this for sidebar filtering.
 */
export function canAccessRoute(userRole: string | null | undefined, allowed: string[]): boolean {
  if (isSuperAdminRole(userRole)) return true;
  return hasAnyRole(userRole, allowed);
}
