const jwt = require('jsonwebtoken');
const { promisify } = require('util');
const db = require('../config/database');
const AppError = require('../utils/AppError');
const catchAsync = require('../utils/catchAsync');
const { normalizeRole } = require('../utils/roleUtils');

exports.protect = catchAsync(async (req, res, next) => {
  // 1) Getting token and check if it's there
  let token;
  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    token = req.headers.authorization.split(' ')[1];
  } else if (req.query && req.query.token) {
    // Allow token via query for authenticated file downloads / PDF links
    token = req.query.token;
  }

  if (!token) {
    return next(
      new AppError('You are not logged in! Please log in to get access.', 401)
    );
  }

  // 2) Verification token
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    return next(new AppError('Server misconfiguration: JWT_SECRET is not set.', 500));
  }
  if (secret === 'your_jwt_secret_key') {
    console.warn('[Auth] WARNING: JWT_SECRET is still the insecure default. Change it in .env');
  }
  let decoded;
  try {
    decoded = await promisify(jwt.verify)(token, secret);
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('Your session has expired. Please log in again.', 401));
    }
    return next(new AppError('Invalid token. Please log in again.', 401));
  }

  // 2b) Support dedicated Field Employee Tracker login tokens (works even if employee has no main users row)
  if (decoded.fieldTracker && decoded.employeeId) {
    const { rows: empRows } = await db.query(`
      SELECT e.id AS employee_id, e.user_id, e.employee_code, e.first_name, e.last_name,
             e.company_id, e.branch_id, e.status AS emp_status,
             e.active_session_id,
             c.name AS company_name, b.branch_name,
             etc.id AS cred_id, etc.username AS tracker_username, etc.is_active AS cred_active
      FROM employees e
      LEFT JOIN companies c ON e.company_id = c.id
      LEFT JOIN branches b ON e.branch_id = b.id
      LEFT JOIN employee_tracker_credentials etc ON etc.employee_id = e.id
      WHERE e.id = $1 AND e.deleted_at IS NULL
    `, [decoded.employeeId]);

    const emp = empRows[0];
    if (!emp || emp.emp_status !== 'active') {
      return next(new AppError('Employee account is inactive or no longer exists.', 401));
    }
    if (decoded.credId && (!emp.cred_id || emp.cred_active === false)) {
      return next(new AppError('Your Field Tracking login has been disabled by Tracker Admin.', 401));
    }
    // Single active device session enforcement: if session was reset or replaced by Admin, expire old token
    if (decoded.sid && (!emp.active_session_id || emp.active_session_id !== decoded.sid)) {
      return next(new AppError('Your session was logged out or reset by Admin. Please login again.', 401));
    }

    req.user = {
      id: emp.user_id || emp.employee_id,
      email: emp.tracker_username || `${emp.employee_code}@field.local`,
      tracker_username: emp.tracker_username || null,
      first_name: emp.first_name,
      last_name: emp.last_name,
      employee_code: emp.employee_code,
      is_active: true,
      role: 'EMPLOYEE',
      roleRaw: 'Employee',
      company_id: emp.company_id,
      company_name: emp.company_name || null,
      branch_id: emp.branch_id,
      branch_name: emp.branch_name || null,
      assigned_company_id: emp.company_id,
      assigned_branch_id: emp.branch_id,
      tenant_id: emp.company_id,
      employee_id: emp.employee_id,
      is_field_tracker: true,
      has_tracker_admin_access: false
    };
    return next();
  }

  // 3) Check if user still exists
  const { rows } = await db.query(`
    SELECT u.id, u.email,
           COALESCE(NULLIF(TRIM(e.first_name), ''), u.first_name) AS first_name,
           COALESCE(NULLIF(TRIM(e.last_name), ''), u.last_name) AS last_name,
           e.employee_code,
           u.is_active, r.name as role,
           COALESCE(u.company_id, e.company_id) as company_id, COALESCE(u.branch_id, e.branch_id) as branch_id, e.id as employee_id
    FROM users u
    JOIN roles r ON u.role_id = r.id
    LEFT JOIN employees e ON u.id = e.user_id AND e.deleted_at IS NULL
    WHERE u.id = $1 AND u.deleted_at IS NULL
  `, [decoded.id]);

  const currentUser = rows[0];
  if (!currentUser) {
    return next(
      new AppError('The user belonging to this token does no longer exist.', 401)
    );
  }

  // 4) Check if user is active
  if (!currentUser.is_active) {
    return next(new AppError('This account has been deactivated.', 401));
  }

  // Normalize role once so all services see consistent SUPER_ADMIN / COMPANY_ADMIN / etc.
  currentUser.roleRaw = currentUser.role;
  currentUser.role = normalizeRole(currentUser.role);

  // Preserve exact DB-assigned tenant scope BEFORE any fallback assignment
  currentUser.assigned_company_id = currentUser.company_id || null;
  currentUser.assigned_branch_id = currentUser.branch_id || null;

  // Check delegated Tracker Admin portal access grant (for Branch Admin / Company Admin / Employee)
  currentUser.has_tracker_admin_access = false;
  currentUser.tracker_company_id = null;
  currentUser.tracker_branch_id = null;
  currentUser.tracker_access_type = null;
  try {
    const grantRes = await db.query(
      `SELECT company_id, scope_branch_id, target_type
       FROM tracker_portal_access_grants
       WHERE user_id = $1 AND is_active = true
       LIMIT 1`,
      [currentUser.id]
    );
    if (grantRes.rows.length > 0) {
      currentUser.has_tracker_admin_access = true;
      currentUser.tracker_company_id = grantRes.rows[0].company_id || currentUser.assigned_company_id;
      currentUser.tracker_branch_id = grantRes.rows[0].scope_branch_id || null;
      currentUser.tracker_access_type = grantRes.rows[0].target_type || null;
    }
  } catch (_) {
    // Table may not exist yet before first WorkAreaTracking schema init
  }

  // Ensure valid active company_id and branch_id (no cross-company fallback for tenant users)
  if (currentUser.company_id) {
    const compCheck = await db.query(
      'SELECT id, COALESCE(is_active, true) AS is_active FROM companies WHERE id = $1 AND deleted_at IS NULL',
      [currentUser.company_id]
    );
    if (compCheck.rows.length === 0) {
      currentUser.company_id = null;
    } else if (compCheck.rows[0].is_active === false && currentUser.role !== 'SUPER_ADMIN') {
      return next(new AppError('Your company account is currently suspended. Please contact support.', 403));
    }
  }
  if (!currentUser.company_id) {
    const activeComp = await db.query('SELECT id FROM companies WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1');
    if (activeComp.rows.length > 0) {
      currentUser.company_id = activeComp.rows[0].id;
    }
  }

  if (currentUser.branch_id) {
    const branchCheck = await db.query(
      'SELECT id FROM branches WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL',
      [currentUser.branch_id, currentUser.company_id]
    );
    if (branchCheck.rows.length === 0) {
      currentUser.branch_id = null;
      currentUser.assigned_branch_id = null;
    }
  }
  if (!currentUser.branch_id && currentUser.company_id && currentUser.role !== 'TRACKER_ADMIN' && currentUser.role !== 'TRACKING_ADMIN') {
    const activeBranch = await db.query(
      'SELECT id FROM branches WHERE company_id = $1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1',
      [currentUser.company_id]
    );
    if (activeBranch.rows.length > 0) {
      currentUser.branch_id = activeBranch.rows[0].id;
    }
  }

  // Alias used by some DMS code that incorrectly read tenant_id
  currentUser.tenant_id = currentUser.company_id;

  // GRANT ACCESS TO PROTECTED ROUTE
  req.user = currentUser;
  next();
});

exports.restrictTo = (...roles) => {
  return (req, res, next) => {
    const userRole = normalizeRole(req.user.role);

    // Bypass all role restrictions for SUPER_ADMIN
    if (userRole === 'SUPER_ADMIN' || userRole === 'SUPERADMIN') {
      return next();
    }

    // Normalize route allowed roles
    const allowedRoles = roles.map((r) => normalizeRole(r));

    // If route allows any management role (ADMIN, HR, COMPANY_ADMIN, BRANCH_ADMIN), grant access to all management variants
    if (
      allowedRoles.includes('ADMIN') ||
      allowedRoles.includes('HR') ||
      allowedRoles.includes('COMPANY_ADMIN') ||
      allowedRoles.includes('BRANCH_ADMIN')
    ) {
      allowedRoles.push('COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'HR_MANAGER', 'HR_ADMIN', 'ADMIN', 'FINANCE');
    }

    if (!allowedRoles.includes(userRole)) {
      return next(
        new AppError('You do not have permission to perform this action', 403)
      );
    }
    next();
  };
};
