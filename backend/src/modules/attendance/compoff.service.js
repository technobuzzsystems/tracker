const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const { isSuperAdmin, isBranchAdmin, normalizeRole } = require('../../utils/roleUtils');

exports.getAllCompOffCredits = async (query, userCtx = {}) => {
  const { page = 1, limit = 10, employeeId, status, companyId: queryCompanyId } = query;
  const offset = (page - 1) * limit;

  const conditions = ['1=1'];
  const values = [];
  let paramCount = 1;

  const role = normalizeRole(userCtx.roleName || userCtx.role);
  const companyId = userCtx.companyId || userCtx.company_id || queryCompanyId;
  const branchId = userCtx.branchId || userCtx.branch_id;

  if (!isSuperAdmin(role)) {
    if (role === 'employee' && userCtx.userId) {
      conditions.push(`e.user_id = $${paramCount}`);
      values.push(userCtx.userId);
      paramCount++;
    }
    if (companyId) {
      conditions.push(`e.company_id = $${paramCount}`);
      values.push(companyId);
      paramCount++;
    }
    if (isBranchAdmin(role) && branchId) {
      conditions.push(`e.branch_id = $${paramCount}`);
      values.push(branchId);
      paramCount++;
    }
  }

  if (employeeId) {
    conditions.push(`c.employee_id = $${paramCount}`);
    values.push(employeeId);
    paramCount++;
  }
  if (status) {
    conditions.push(`c.status = $${paramCount}`);
    values.push(status);
    paramCount++;
  }

  const whereClause = 'WHERE ' + conditions.join(' AND ');

  const countQuery = `
    SELECT COUNT(*) as total 
    FROM comp_off_credits c 
    JOIN employees e ON c.employee_id = e.id 
    ${whereClause}
  `;
  
  const dataQuery = `
    SELECT 
      c.*, 
      e.first_name, e.last_name, e.employee_code,
      u.first_name as approver_first_name, u.last_name as approver_last_name, 
      r.name as approver_role
    FROM comp_off_credits c
    JOIN employees e ON c.employee_id = e.id
    LEFT JOIN users u ON c.approved_by = u.id
    LEFT JOIN roles r ON u.role_id = r.id
    ${whereClause}
    ORDER BY c.worked_date DESC
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;
  
  values.push(limit, offset);

  const [countResult, dataResult] = await Promise.all([
    db.query(countQuery, values.slice(0, paramCount - 1)),
    db.query(dataQuery, values)
  ]);

  return {
    credits: dataResult.rows,
    pagination: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total: parseInt(countResult.rows[0].total, 10),
      totalPages: Math.ceil(parseInt(countResult.rows[0].total, 10) / limit)
    }
  };
};

exports.createCompOffCredit = async (data, createdBy) => {
  const { employeeId, workedDate, workType, workedHours, daysEarned, reason } = data;
  
  // Calculate expiry based on policy
  const empRes = await db.query('SELECT company_id FROM employees WHERE id = $1', [employeeId]);
  let validityDays = 30; // default
  if (empRes.rows.length > 0) {
    const policyRes = await db.query('SELECT comp_off_validity_days FROM attendance_policy_settings ORDER BY created_at DESC LIMIT 1');
    if (policyRes.rows.length > 0) {
      validityDays = policyRes.rows[0].comp_off_validity_days || 30;
    }
  }

  const query = `
    INSERT INTO comp_off_credits (employee_id, worked_date, work_type, worked_hours, days_earned, reason, created_by, status, expires_at)
    VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $2::date + $8::int)
    ON CONFLICT (employee_id, worked_date) DO UPDATE SET
      work_type = EXCLUDED.work_type,
      worked_hours = EXCLUDED.worked_hours,
      days_earned = EXCLUDED.days_earned,
      reason = EXCLUDED.reason,
      status = 'pending',
      updated_at = CURRENT_TIMESTAMP
    RETURNING *
  `;
  
  const values = [employeeId, workedDate, workType, workedHours || 0, daysEarned, reason, createdBy, validityDays];
  const { rows } = await db.query(query, values);
  return rows[0];
};

exports.updateCompOffStatus = async (id, data, updatedBy) => {
  const { status, daysEarned } = data;
  
  const query = `
    UPDATE comp_off_credits
    SET status = $1, days_earned = COALESCE($2, days_earned), approved_by = $3, approved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
    WHERE id = $4
    RETURNING *
  `;
  
  const values = [status, daysEarned, updatedBy, id];
  const { rows } = await db.query(query, values);
  
  if (rows.length === 0) {
    throw new AppError('Comp-off credit request not found', 404);
  }

  return rows[0];
};
