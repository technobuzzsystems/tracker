const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const { isSuperAdmin, isBranchAdmin, normalizeRole } = require('../../utils/roleUtils');

exports.getAllOvertimeRequests = async (query, userCtx = {}) => {
  const { page = 1, limit = 10, employeeId, date, status, companyId: queryCompanyId } = query;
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
    conditions.push(`o.employee_id = $${paramCount}`);
    values.push(employeeId);
    paramCount++;
  }
  if (date) {
    conditions.push(`o.date = $${paramCount}`);
    values.push(date);
    paramCount++;
  }
  if (status) {
    conditions.push(`o.status = $${paramCount}`);
    values.push(status);
    paramCount++;
  }

  const whereClause = 'WHERE ' + conditions.join(' AND ');

  const countQuery = `
    SELECT COUNT(*) as total 
    FROM overtime_requests o 
    JOIN employees e ON o.employee_id = e.id 
    ${whereClause}
  `;
  
  const dataQuery = `
    SELECT 
      o.*, 
      e.first_name, e.last_name, e.employee_code,
      u.first_name as approver_first_name, u.last_name as approver_last_name, 
      r.name as approver_role
    FROM overtime_requests o
    JOIN employees e ON o.employee_id = e.id
    LEFT JOIN users u ON o.approved_by = u.id
    LEFT JOIN roles r ON u.role_id = r.id
    ${whereClause}
    ORDER BY o.date DESC
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;
  
  values.push(limit, offset);

  const [countResult, dataResult] = await Promise.all([
    db.query(countQuery, values.slice(0, paramCount - 1)),
    db.query(dataQuery, values)
  ]);

  return {
    requests: dataResult.rows,
    pagination: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total: parseInt(countResult.rows[0].total, 10),
      totalPages: Math.ceil(parseInt(countResult.rows[0].total, 10) / limit)
    }
  };
};

exports.createOvertimeRequest = async (data, createdBy) => {
  const { employeeId, date, expectedOtUntil, reason } = data;
  
  const query = `
    INSERT INTO overtime_requests (employee_id, date, expected_ot_until, reason, created_by, status)
    VALUES ($1, $2, $3, $4, $5, 'pending')
    ON CONFLICT (employee_id, date) DO UPDATE SET
      expected_ot_until = EXCLUDED.expected_ot_until,
      reason = EXCLUDED.reason,
      status = 'pending',
      updated_at = CURRENT_TIMESTAMP
    RETURNING *
  `;
  
  const values = [employeeId, date, expectedOtUntil, reason, createdBy];
  const { rows } = await db.query(query, values);
  return rows[0];
};

exports.updateOvertimeStatus = async (id, data, updatedBy) => {
  const { status, approvedHours, approved_hours } = data;
  const hours = approvedHours !== undefined ? approvedHours : approved_hours;
  
  const query = `
    UPDATE overtime_requests
    SET status = $1, approved_hours = $2, approved_by = $3, approved_at = CURRENT_TIMESTAMP, updated_at = CURRENT_TIMESTAMP
    WHERE id = $4
    RETURNING *
  `;
  
  const values = [status, hours || 0, updatedBy, id];
  const { rows } = await db.query(query, values);
  
  if (rows.length === 0) {
    throw new AppError('Overtime request not found', 404);
  }
  
  // Also update attendance table ot_status and ot_approved_hours
  const otReq = rows[0];
  await db.query(`
    UPDATE attendance 
    SET ot_status = $1, ot_approved_hours = $2, ot_approved_by = $3, ot_approved_at = CURRENT_TIMESTAMP
    WHERE employee_id = $4 AND date = $5
  `, [status, hours || 0, updatedBy, otReq.employee_id, otReq.date]);

  return otReq;
};
