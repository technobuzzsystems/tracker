const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const { normalizeRole } = require('../../utils/roleUtils');

const signToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '365d',
  });
};

async function getTrackerAccessGrant(userId) {
  try {
    const { rows } = await db.query(
      `SELECT g.company_id, g.scope_branch_id, g.target_type,
              c.name AS tracker_company_name, b.branch_name AS tracker_branch_name
       FROM tracker_portal_access_grants g
       LEFT JOIN companies c ON g.company_id = c.id
       LEFT JOIN branches b ON g.scope_branch_id = b.id
       WHERE g.user_id = $1 AND g.is_active = true
       LIMIT 1`,
      [userId]
    );
    return rows[0] || null;
  } catch (_) {
    return null;
  }
}

exports.login = async (email, password) => {
  // 1) Find user by email and get role + assigned company/branch
  const { rows } = await db.query(
    `SELECT u.id, u.email, u.password_hash,
            COALESCE(NULLIF(TRIM(e.first_name), ''), u.first_name) AS first_name,
            COALESCE(NULLIF(TRIM(e.last_name), ''), u.last_name) AS last_name,
            e.employee_code,
            u.is_active,
            COALESCE(u.company_id, e.company_id) AS company_id,
            COALESCE(u.branch_id, e.branch_id) AS branch_id,
            c.name AS company_name,
            b.branch_name,
            e.id AS employee_id,
            r.name AS role
     FROM users u
     JOIN roles r ON u.role_id = r.id
     LEFT JOIN employees e ON e.user_id = u.id AND e.deleted_at IS NULL
     LEFT JOIN companies c ON COALESCE(u.company_id, e.company_id) = c.id
     LEFT JOIN branches b ON COALESCE(u.branch_id, e.branch_id) = b.id
     WHERE lower(u.email) = lower($1) AND u.deleted_at IS NULL`,
    [email]
  );

  const user = rows[0];

  // 2) Check if user exists and password is correct
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new AppError('Invalid email or password', 401);
  }

  // 3) Check if active
  if (!user.is_active) {
    throw new AppError('This account is deactivated', 401);
  }

  // 4) Generate token
  const token = signToken(user.id);
  const grant = await getTrackerAccessGrant(user.id);

  // 5) Return token and user profile (normalized role for FE guards)
  const userProfile = {
    id: user.id,
    firstName: user.first_name,
    lastName: user.last_name,
    employeeCode: user.employee_code || null,
    email: user.email,
    role: normalizeRole(user.role),
    roleRaw: user.role,
    company_id: user.company_id,
    companyName: grant?.tracker_company_name || user.company_name || null,
    branch_id: grant ? (grant.scope_branch_id || null) : (user.branch_id || null),
    branchName: grant ? (grant.tracker_branch_name || null) : (user.branch_name || null),
    employee_id: user.employee_id,
    hasTrackerAdminAccess: !!grant,
    trackerAccessType: grant?.target_type || null
  };

  return { token, user: userProfile };
};

exports.getMe = async (userId) => {
  const { rows } = await db.query(
    `SELECT u.id, u.email,
            COALESCE(NULLIF(TRIM(e.first_name), ''), u.first_name) AS first_name,
            COALESCE(NULLIF(TRIM(e.last_name), ''), u.last_name) AS last_name,
            e.employee_code,
            COALESCE(u.company_id, e.company_id) AS company_id,
            COALESCE(u.branch_id, e.branch_id) AS branch_id,
            c.name AS company_name,
            b.branch_name,
            e.id AS employee_id,
            r.name AS role
     FROM users u
     JOIN roles r ON u.role_id = r.id
     LEFT JOIN employees e ON e.user_id = u.id AND e.deleted_at IS NULL
     LEFT JOIN companies c ON COALESCE(u.company_id, e.company_id) = c.id
     LEFT JOIN branches b ON COALESCE(u.branch_id, e.branch_id) = b.id
     WHERE u.id = $1 AND u.deleted_at IS NULL`,
    [userId]
  );

  const user = rows[0];
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const grant = await getTrackerAccessGrant(user.id);

  return {
    id: user.id,
    firstName: user.first_name,
    lastName: user.last_name,
    employeeCode: user.employee_code || null,
    email: user.email,
    role: normalizeRole(user.role),
    roleRaw: user.role,
    company_id: user.company_id,
    companyName: grant?.tracker_company_name || user.company_name || null,
    branch_id: grant ? (grant.scope_branch_id || null) : (user.branch_id || null),
    branchName: grant ? (grant.tracker_branch_name || null) : (user.branch_name || null),
    employee_id: user.employee_id,
    hasTrackerAdminAccess: !!grant,
    trackerAccessType: grant?.target_type || null
  };
};

exports.updatePassword = async (userId, currentPassword, newPassword) => {
  const { rows } = await db.query(
    `SELECT password_hash FROM users WHERE id = $1 AND deleted_at IS NULL`,
    [userId]
  );

  const user = rows[0];
  if (!user) {
    throw new AppError('User not found', 404);
  }

  const isPasswordCorrect = await bcrypt.compare(currentPassword, user.password_hash);
  if (!isPasswordCorrect) {
    throw new AppError('Incorrect current password', 400);
  }

  const newPasswordHash = await bcrypt.hash(newPassword, 12);

  await db.query(
    `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
    [newPasswordHash, userId]
  );
};

exports.updateCredentials = async (userId, email, currentPassword, newPassword) => {
  const { rows } = await db.query(
    `SELECT email, password_hash FROM users WHERE id = $1 AND deleted_at IS NULL`,
    [userId]
  );

  const user = rows[0];
  if (!user) {
    throw new AppError('User not found', 404);
  }

  // Verify current password
  const isPasswordCorrect = await bcrypt.compare(currentPassword, user.password_hash);
  if (!isPasswordCorrect) {
    throw new AppError('Incorrect current password', 400);
  }

  // Update email if provided and changed
  if (email && email.toLowerCase() !== user.email.toLowerCase()) {
    // Check if new email exists
    const emailCheck = await db.query(
      `SELECT id FROM users WHERE lower(email) = lower($1) AND id != $2 AND deleted_at IS NULL`,
      [email, userId]
    );
    if (emailCheck.rows.length > 0) {
      throw new AppError('Email is already in use', 400);
    }
    await db.query(
      `UPDATE users SET email = $1, updated_at = NOW() WHERE id = $2`,
      [email, userId]
    );
  }

  // Update password if provided
  if (newPassword) {
    const newPasswordHash = await bcrypt.hash(newPassword, 12);
    await db.query(
      `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
      [newPasswordHash, userId]
    );
  }
};
