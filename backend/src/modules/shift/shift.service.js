const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const { isSuperAdmin, isBranchAdmin, normalizeRole } = require('../../utils/roleUtils');

const roleOf = (userCtx) => normalizeRole(userCtx?.role || userCtx?.roleName);

// ─── Helpers ─────────────────────────────────────────────────────────────────

function formatShift(s) {
  if (!s) return s;
  return {
    id: s.id,
    companyId: s.company_id,
    branchId: s.branch_id,
    name: s.name,
    shiftType: s.shift_type,
    startTime: s.start_time,
    endTime: s.end_time,
    breakDurationMinutes: s.break_duration_minutes,
    weeklyOff: s.weekly_off,
    graceTimeMinutes: s.grace_time_minutes,
    overtimeEnabled: s.overtime_enabled,
    overtimeAfterMinutes: s.overtime_after_minutes,
    isActive: s.is_active,
    createdAt: s.created_at,
    updatedAt: s.updated_at,
    createdBy: s.created_by,
    branchName: s.branch_name || null,
    companyName: s.company_name || null,
  };
}

function formatAssignment(a) {
  if (!a) return a;
  return {
    id: a.id,
    employeeId: a.employee_id,
    employeeName: a.employee_name || null,
    employeeCode: a.employee_code || null,
    shiftId: a.shift_id,
    shiftName: a.shift_name || null,
    startTime: a.start_time || null,
    endTime: a.end_time || null,
    effectiveFrom: a.effective_from,
    effectiveTo: a.effective_to,
    isActive: a.is_active,
    assignedBy: a.assigned_by,
    createdAt: a.created_at,
  };
}

// ─── Shift CRUD ───────────────────────────────────────────────────────────────

exports.getAllShifts = async (query, userCtx) => {
  const { search, branchId, isActive, page = 1, limit = 50 } = query;
  const offset = (page - 1) * limit;
  const values = [];
  const conditions = ['s.deleted_at IS NULL'];
  let p = 1;

  // Tenant isolation
  if (!isSuperAdmin(roleOf(userCtx))) {
    conditions.push(`s.company_id = $${p++}`);
    values.push(userCtx.company_id);
  }

  // BRANCH_ADMIN sees own branch + company-wide (branch_id IS NULL) shifts
  if (isBranchAdmin(roleOf(userCtx)) && userCtx.branch_id) {
    conditions.push(`(s.branch_id = $${p} OR s.branch_id IS NULL)`);
    values.push(userCtx.branch_id);
    p++;
  } else if (branchId) {
    conditions.push(`s.branch_id = $${p++}`);
    values.push(branchId);
  }

  if (isActive !== undefined) {
    conditions.push(`s.is_active = $${p++}`);
    values.push(isActive === 'true' || isActive === true);
  }

  if (search) {
    conditions.push(`s.name ILIKE $${p++}`);
    values.push(`%${search}%`);
  }

  const where = 'WHERE ' + conditions.join(' AND ');

  const countResult = await db.query(`SELECT COUNT(*) AS total FROM shifts s ${where}`, values);
  const dataResult = await db.query(
    `SELECT s.*, b.branch_name, c.name AS company_name
     FROM shifts s
     LEFT JOIN branches b ON s.branch_id = b.id
     LEFT JOIN companies c ON s.company_id = c.id
     ${where}
     ORDER BY s.created_at DESC
     LIMIT $${p} OFFSET $${p + 1}`,
    [...values, parseInt(limit), offset]
  );

  return {
    shifts: dataResult.rows.map(formatShift),
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total: parseInt(countResult.rows[0].total),
      totalPages: Math.ceil(parseInt(countResult.rows[0].total) / parseInt(limit)),
    },
  };
};

exports.getShiftById = async (id, userCtx) => {
  const conditions = ['s.id = $1', 's.deleted_at IS NULL'];
  const values = [id];
  let p = 2;

  if (!isSuperAdmin(roleOf(userCtx))) {
    conditions.push(`s.company_id = $${p++}`);
    values.push(userCtx.company_id);
  }

  const result = await db.query(
    `SELECT s.*, b.branch_name, c.name AS company_name
     FROM shifts s
     LEFT JOIN branches b ON s.branch_id = b.id
     LEFT JOIN companies c ON s.company_id = c.id
     WHERE ${conditions.join(' AND ')}`,
    values
  );

  if (!result.rows[0]) throw new AppError('Shift not found', 404);
  return formatShift(result.rows[0]);
};

exports.createShift = async (data, userCtx) => {
  const {
    name, shiftType = 'general', startTime, endTime,
    breakDurationMinutes = 60, weeklyOff = ['sunday'],
    graceTimeMinutes = 15, overtimeEnabled = false, overtimeAfterMinutes = 0,
    branchId, isActive = true,
  } = data;

  // Determine company_id: SUPER_ADMIN can pass companyId, others use their own
  const companyId = isSuperAdmin(roleOf(userCtx)) ? (data.companyId || userCtx.company_id) : userCtx.company_id;

  // BRANCH_ADMIN can only create for their own branch
  const effectiveBranchId = isBranchAdmin(roleOf(userCtx)) ? userCtx.branch_id : (branchId || null);

  const result = await db.query(
    `INSERT INTO shifts
       (company_id, branch_id, name, shift_type, start_time, end_time,
        break_duration_minutes, weekly_off, grace_time_minutes,
        overtime_enabled, overtime_after_minutes, is_active, created_by, updated_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13)
     RETURNING *`,
    [companyId, effectiveBranchId, name, shiftType, startTime, endTime,
     breakDurationMinutes, weeklyOff, graceTimeMinutes,
     overtimeEnabled, overtimeAfterMinutes, isActive, userCtx.id]
  );

  return formatShift(result.rows[0]);
};

exports.updateShift = async (id, data, userCtx) => {
  // Verify ownership
  await exports.getShiftById(id, userCtx);

  const allowed = [
    'name', 'shift_type', 'start_time', 'end_time',
    'break_duration_minutes', 'weekly_off', 'grace_time_minutes',
    'overtime_enabled', 'overtime_after_minutes', 'is_active', 'branch_id',
  ];

  const camelToSnake = {
    name: 'name', shiftType: 'shift_type', startTime: 'start_time',
    endTime: 'end_time', breakDurationMinutes: 'break_duration_minutes',
    weeklyOff: 'weekly_off', graceTimeMinutes: 'grace_time_minutes',
    overtimeEnabled: 'overtime_enabled', overtimeAfterMinutes: 'overtime_after_minutes',
    isActive: 'is_active', branchId: 'branch_id',
  };

  const updates = [];
  const values = [];
  let p = 1;

  for (const [camel, snake] of Object.entries(camelToSnake)) {
    if (data[camel] !== undefined) {
      updates.push(`${snake} = $${p++}`);
      values.push(data[camel]);
    }
  }

  if (updates.length === 0) throw new AppError('No fields to update', 400);

  updates.push(`updated_by = $${p++}`, `updated_at = NOW()`);
  values.push(userCtx.id, id);

  const result = await db.query(
    `UPDATE shifts SET ${updates.join(', ')} WHERE id = $${p} AND deleted_at IS NULL RETURNING *`,
    values
  );

  return formatShift(result.rows[0]);
};

exports.deleteShift = async (id, userCtx) => {
  await exports.getShiftById(id, userCtx);

  await db.query(
    `UPDATE shifts SET deleted_at = NOW(), updated_by = $1, updated_at = NOW() WHERE id = $2`,
    [userCtx.id, id]
  );

  return { id };
};

// ─── Shift Assignment ─────────────────────────────────────────────────────────

exports.assignShift = async (data, userCtx) => {
  const { employeeId, shiftId, effectiveFrom, effectiveTo } = data;

  // Verify shift exists and belongs to the user's company
  const shiftCheck = await db.query(
    'SELECT id, company_id FROM shifts WHERE id=$1 AND deleted_at IS NULL',
    [shiftId]
  );
  if (!shiftCheck.rows[0]) throw new AppError('Shift not found', 404);

  if (!isSuperAdmin(roleOf(userCtx)) && shiftCheck.rows[0].company_id !== userCtx.company_id) {
    throw new AppError('Shift does not belong to your company', 403);
  }

  // Verify employee exists and belongs to branch (for BRANCH_ADMIN)
  const empCheck = await db.query(
    'SELECT id, company_id, branch_id FROM employees WHERE id=$1 AND deleted_at IS NULL',
    [employeeId]
  );
  if (!empCheck.rows[0]) throw new AppError('Employee not found', 404);

  if (isBranchAdmin(roleOf(userCtx)) && empCheck.rows[0].branch_id !== userCtx.branch_id) {
    throw new AppError('Employee does not belong to your branch', 403);
  }

  // Deactivate any existing active assignment for this employee
  await db.query(
    `UPDATE employee_shifts SET is_active = false, updated_at = NOW()
     WHERE employee_id = $1 AND is_active = true`,
    [employeeId]
  );

  // Create new assignment
  const result = await db.query(
    `INSERT INTO employee_shifts (employee_id, shift_id, effective_from, effective_to, assigned_by, is_active)
     VALUES ($1, $2, $3, $4, $5, true)
     RETURNING *`,
    [employeeId, shiftId, effectiveFrom, effectiveTo || null, userCtx.id]
  );

  return formatAssignment(result.rows[0]);
};

exports.bulkAssignShift = async (data, userCtx) => {
  const { employeeIds, shiftId, effectiveFrom, effectiveTo } = data;

  const results = [];
  for (const employeeId of employeeIds) {
    const result = await exports.assignShift(
      { employeeId, shiftId, effectiveFrom, effectiveTo },
      userCtx
    );
    results.push(result);
  }
  return results;
};

exports.getAllAssignments = async (query, userCtx) => {
  const { employeeId, shiftId, branchId, isActive, page = 1, limit = 50 } = query;
  const offset = (page - 1) * limit;
  const conditions = ['es.id IS NOT NULL'];
  const values = [];
  let p = 1;

  if (!isSuperAdmin(roleOf(userCtx))) {
    conditions.push(`e.company_id = $${p++}`);
    values.push(userCtx.company_id);
  }

  if (isBranchAdmin(roleOf(userCtx)) && userCtx.branch_id) {
    conditions.push(`e.branch_id = $${p++}`);
    values.push(userCtx.branch_id);
  } else if (branchId) {
    conditions.push(`e.branch_id = $${p++}`);
    values.push(branchId);
  }

  if (employeeId) {
    conditions.push(`es.employee_id = $${p++}`);
    values.push(employeeId);
  }

  if (shiftId) {
    conditions.push(`es.shift_id = $${p++}`);
    values.push(shiftId);
  }

  if (isActive !== undefined) {
    conditions.push(`es.is_active = $${p++}`);
    values.push(isActive === 'true' || isActive === true);
  }

  const where = 'WHERE ' + conditions.join(' AND ');

  const countResult = await db.query(
    `SELECT COUNT(*) AS total FROM employee_shifts es
     JOIN employees e ON es.employee_id = e.id
     ${where}`,
    values
  );

  const dataResult = await db.query(
    `SELECT es.*,
            CONCAT(u.first_name, ' ', u.last_name) AS employee_name,
            e.employee_code,
            s.name AS shift_name,
            s.start_time,
            s.end_time
     FROM employee_shifts es
     JOIN employees e ON es.employee_id = e.id
     JOIN users u ON e.user_id = u.id
     JOIN shifts s ON es.shift_id = s.id
     ${where}
     ORDER BY es.created_at DESC
     LIMIT $${p} OFFSET $${p + 1}`,
    [...values, parseInt(limit), offset]
  );

  return {
    assignments: dataResult.rows.map(formatAssignment),
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total: parseInt(countResult.rows[0].total),
      totalPages: Math.ceil(parseInt(countResult.rows[0].total) / parseInt(limit)),
    },
  };
};

exports.getEmployeeShift = async (employeeId, userCtx) => {
  // Scope check
  const empCheck = await db.query(
    'SELECT id, company_id, branch_id FROM employees WHERE id=$1 AND deleted_at IS NULL',
    [employeeId]
  );
  if (!empCheck.rows[0]) throw new AppError('Employee not found', 404);

  if (!isSuperAdmin(roleOf(userCtx)) && empCheck.rows[0].company_id !== userCtx.company_id) {
    throw new AppError('Access denied', 403);
  }

  const result = await db.query(
    `SELECT es.*, s.name AS shift_name, s.start_time, s.end_time, s.shift_type,
            s.break_duration_minutes, s.weekly_off, s.grace_time_minutes, s.overtime_enabled,
            CONCAT(u2.first_name, ' ', u2.last_name) AS employee_name,
            e.employee_code
     FROM employee_shifts es
     JOIN shifts s ON es.shift_id = s.id
     JOIN employees e ON es.employee_id = e.id
     JOIN users u2 ON e.user_id = u2.id
     WHERE es.employee_id = $1 AND es.is_active = true
     ORDER BY es.created_at DESC
     LIMIT 1`,
    [employeeId]
  );

  return result.rows[0] ? formatAssignment(result.rows[0]) : null;
};

exports.removeAssignment = async (id, userCtx) => {
  const check = await db.query(
    `SELECT es.*, e.company_id, e.branch_id FROM employee_shifts es
     JOIN employees e ON es.employee_id = e.id
     WHERE es.id = $1`,
    [id]
  );
  if (!check.rows[0]) throw new AppError('Assignment not found', 404);

  if (!isSuperAdmin(roleOf(userCtx)) && check.rows[0].company_id !== userCtx.company_id) {
    throw new AppError('Access denied', 403);
  }

  if (isBranchAdmin(roleOf(userCtx)) && check.rows[0].branch_id !== userCtx.branch_id) {
    throw new AppError('Access denied — not your branch', 403);
  }

  await db.query('DELETE FROM employee_shifts WHERE id=$1', [id]);
  return { id };
};

// ESS: get my shift (called with employee's own employee_id)
exports.getMyShift = async (userId) => {
  const empRes = await db.query(
    'SELECT id FROM employees WHERE user_id=$1 AND deleted_at IS NULL LIMIT 1',
    [userId]
  );
  if (!empRes.rows[0]) throw new AppError('Employee record not found', 404);

  const result = await db.query(
    `SELECT es.*, s.name AS shift_name, s.start_time, s.end_time, s.shift_type,
            s.break_duration_minutes, s.weekly_off, s.grace_time_minutes, s.overtime_enabled,
            s.overtime_after_minutes
     FROM employee_shifts es
     JOIN shifts s ON es.shift_id = s.id
     WHERE es.employee_id = $1 AND es.is_active = true
     ORDER BY es.created_at DESC LIMIT 1`,
    [empRes.rows[0].id]
  );

  return result.rows[0] || null;
};
