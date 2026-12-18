const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const auditService = require('../audit/audit.service');
const { isManagement, isSuperAdmin, isBranchAdmin, normalizeRole } = require('../../utils/roleUtils');

const getEmpIdForUser = async (userId) => {
  if (!userId) return null;
  const res = await db.query('SELECT id FROM employees WHERE user_id = $1 AND deleted_at IS NULL', [userId]);
  return res.rows[0]?.id || null;
};

const daysBetweenInclusive = (from, to) => {
  const f = new Date(from);
  const t = new Date(to);
  const diff = Math.ceil((t - f) / (1000 * 60 * 60 * 24));
  return diff + 1;
};

const assertLeaveTenantAccess = async (leave, reqUser) => {
  if (!reqUser) return;
  const role = normalizeRole(reqUser.role);
  if (isSuperAdmin(role)) return;

  if (isManagement(role)) {
    if (reqUser.company_id) {
      const emp = await db.query(
        'SELECT company_id, branch_id FROM employees WHERE id = $1 AND deleted_at IS NULL',
        [leave.employee_id]
      );
      if (emp.rows.length === 0 || emp.rows[0].company_id !== reqUser.company_id) {
        throw new AppError('You do not have permission to access this leave request', 403);
      }
      if (isBranchAdmin(role) && reqUser.branch_id && emp.rows[0].branch_id !== reqUser.branch_id) {
        throw new AppError('You do not have permission to access this leave request', 403);
      }
    }
    return;
  }

  const empId = reqUser.employee_id || await getEmpIdForUser(reqUser.id);
  if (leave.employee_id !== empId) {
    throw new AppError('You do not have permission to view this leave request', 403);
  }
};

exports.createLeave = async (data, createdBy, reqUser = null) => {
  let { employeeId, leaveTypeId, fromDate, toDate, reason, isEmergency, emergencyReason } = data;

  if (!employeeId && createdBy) {
    employeeId = await getEmpIdForUser(createdBy);
  }
  if (!employeeId) throw new AppError('Employee ID is required', 400);

  const emp = await db.query('SELECT id, company_id, branch_id FROM employees WHERE id = $1 AND deleted_at IS NULL', [employeeId]);
  if (emp.rows.length === 0) throw new AppError('Employee not found', 404);

  if (reqUser && !isSuperAdmin(reqUser.role)) {
    if (reqUser.company_id && emp.rows[0].company_id !== reqUser.company_id) {
      throw new AppError('You cannot create leave for employees outside your company', 403);
    }
    if (!isManagement(reqUser.role)) {
      const ownEmpId = reqUser.employee_id || await getEmpIdForUser(reqUser.id);
      if (employeeId !== ownEmpId) throw new AppError('You can only apply leave for yourself', 403);
    }
  }

  if (!fromDate) throw new AppError('fromDate is required', 400);
  if (!toDate) throw new AppError('toDate is required', 400);
  if (new Date(toDate) < new Date(fromDate)) throw new AppError('toDate cannot be earlier than fromDate', 400);
  
  if (isEmergency) {
    if (!emergencyReason) throw new AppError('Emergency reason is mandatory', 400);
  } else {
    if (!reason) throw new AppError('Reason is required for normal leave', 400);
    const today = new Date();
    today.setHours(0,0,0,0);
    const start = new Date(fromDate);
    start.setHours(0,0,0,0);
    const diffTime = start.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    if (diffDays < 1) {
      throw new AppError('Normal leave must be applied at least 1 day before the leave date.', 400);
    }
  }

  const totalDays = daysBetweenInclusive(fromDate, toDate);
  const companyId = emp.rows[0].company_id;

  let paidLeaveTypeId = leaveTypeId;
  let unpaidLeaveTypeId = leaveTypeId;
  const leaveTypesRes = await db.query('SELECT id, is_paid FROM leave_types WHERE company_id = $1 AND deleted_at IS NULL', [companyId]);
  if (leaveTypesRes.rows.length > 0) {
    const paidType = leaveTypesRes.rows.find(t => t.is_paid === true);
    const unpaidType = leaveTypesRes.rows.find(t => t.is_paid === false);
    paidLeaveTypeId = paidType ? paidType.id : leaveTypesRes.rows[0].id;
    unpaidLeaveTypeId = unpaidType ? unpaidType.id : leaveTypesRes.rows[0].id;
  }
  
  let maxPaidLeaves = 0;
  const policyRes = await db.query('SELECT max_paid_leaves FROM attendance_policy_settings ORDER BY created_at DESC LIMIT 1');
  if (policyRes.rows.length > 0) {
    maxPaidLeaves = policyRes.rows[0].max_paid_leaves || 0;
  }

  // Check if leave is Comp-Off
  const leaveTypeRes = await db.query('SELECT leave_code FROM leave_types WHERE id = $1', [leaveTypeId]);
  const isCompOff = leaveTypeRes.rows.length > 0 && leaveTypeRes.rows[0].leave_code === 'CO';

  const fDate = new Date(fromDate);
  const startOfMonth = new Date(fDate.getFullYear(), fDate.getMonth(), 1).toISOString();
  const endOfMonth = new Date(fDate.getFullYear(), fDate.getMonth() + 1, 0).toISOString();

  let paidDays = 0;
  let unpaidDays = 0;
  let finalLeaveTypeId = paidLeaveTypeId;

  if (isCompOff) {
    // Calculate Comp-Off balance
    const earnedCoRes = await db.query(`
      SELECT COALESCE(SUM(days_earned), 0) as total_earned
      FROM comp_off_credits
      WHERE employee_id = $1 AND status = 'approved' AND expires_at >= CURRENT_DATE
    `, [employeeId]);
    
    const usedCoRes = await db.query(`
      SELECT COALESCE(SUM(total_days), 0) as total_used
      FROM leave_requests
      WHERE employee_id = $1 AND leave_type_id = $2 AND status IN ('approved', 'pending') AND deleted_at IS NULL
    `, [employeeId, leaveTypeId]);

    const coBalance = parseFloat(earnedCoRes.rows[0].total_earned) - parseFloat(usedCoRes.rows[0].total_used);
    
    if (totalDays > coBalance) {
      throw new AppError(`Insufficient Comp-Off balance. You have ${coBalance} days available.`, 400);
    }
    
    paidDays = totalDays; // Comp-off is always fully paid
    unpaidDays = 0;
    finalLeaveTypeId = leaveTypeId; // Keep it as CO
  } else {
    let takenRes;
    const coTypeRes = await db.query("SELECT id FROM leave_types WHERE leave_code = 'CO' AND company_id = $1 LIMIT 1", [companyId]);
    const coTypeId = coTypeRes.rows[0]?.id || null;
    
    if (coTypeId) {
      takenRes = await db.query(`
        SELECT COALESCE(SUM(paid_days), 0) as taken
        FROM leave_requests
        WHERE employee_id = $1 AND status = 'approved' AND deleted_at IS NULL
        AND from_date >= $2 AND from_date <= $3
        AND leave_type_id != $4
      `, [employeeId, startOfMonth, endOfMonth, coTypeId]);
    } else {
      takenRes = await db.query(`
        SELECT COALESCE(SUM(paid_days), 0) as taken
        FROM leave_requests
        WHERE employee_id = $1 AND status = 'approved' AND deleted_at IS NULL
        AND from_date >= $2 AND from_date <= $3
      `, [employeeId, startOfMonth, endOfMonth]);
    }
    
    const takenPaidDays = parseFloat(takenRes.rows[0].taken);
    const availablePaidDays = Math.max(0, maxPaidLeaves - takenPaidDays);
    
    if (totalDays <= availablePaidDays) {
      paidDays = totalDays;
    } else {
      paidDays = availablePaidDays;
      unpaidDays = totalDays - availablePaidDays;
    }
    finalLeaveTypeId = paidDays > 0 ? paidLeaveTypeId : unpaidLeaveTypeId;
  }
  
  const status = isEmergency ? 'approved' : 'pending';
  const approvalType = isEmergency ? 'AUTO_EMERGENCY' : 'MANUAL';
  const approvedByRole = isEmergency ? 'System' : null;

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    const insertQ = `
      INSERT INTO leave_requests (
        employee_id, leave_type_id, from_date, to_date, total_days, reason, status, 
        created_by, updated_by, is_emergency, emergency_reason, paid_days, unpaid_days, 
        approval_type, approved_by_role, approved_at
      )
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$8,$9,$10,$11,$12,$13,$14,$15)
      RETURNING *
    `;
    const values = [
      employeeId, finalLeaveTypeId, fromDate, toDate, totalDays, reason || null, status, 
      createdBy, isEmergency, emergencyReason || null, paidDays, unpaidDays, 
      approvalType, approvedByRole, isEmergency ? new Date() : null
    ];
    const { rows } = await client.query(insertQ, values);
    
    if (isEmergency) {
      await client.query(`
        INSERT INTO leave_approval_history (leave_id, action, action_by, action_by_role, remarks)
        VALUES ($1, 'Approved', NULL, 'System', 'Auto-approved emergency leave')
      `, [rows[0].id]);
    }

    await client.query('COMMIT');
    return rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

exports.getAllLeaves = async (query, reqUser) => {
  const { page = 1, limit = 20, status, employeeId } = query;
  const offset = (page - 1) * limit;
  const values = [];
  let param = 1;
  let conditions = ['lr.deleted_at IS NULL'];

  const role = normalizeRole(reqUser?.role);
  const management = isManagement(role);

  if (status) {
    conditions.push(`lr.status = $${param}`);
    values.push(status);
    param++;
  }

  if (employeeId) {
    conditions.push(`lr.employee_id = $${param}`);
    values.push(employeeId);
    param++;
  } else if (!management && reqUser) {
    const empId = reqUser.employee_id || await getEmpIdForUser(reqUser.id);
    if (!empId) {
      return {
        leaves: [],
        pagination: { page: parseInt(page, 10), limit: parseInt(limit, 10), total: 0, totalPages: 0 }
      };
    }
    conditions.push(`lr.employee_id = $${param}`);
    values.push(empId);
    param++;
  }

  // Tenant scope for management users
  if (management && !isSuperAdmin(role) && reqUser?.company_id) {
    conditions.push(`e.company_id = $${param}`);
    values.push(reqUser.company_id);
    param++;
    if (isBranchAdmin(role) && reqUser.branch_id) {
      conditions.push(`e.branch_id = $${param}`);
      values.push(reqUser.branch_id);
      param++;
    }
  }

  const whereClause = 'WHERE ' + conditions.join(' AND ');

  const dataQ = `
    SELECT 
      lr.*, 
      lt.leave_code, lt.leave_name,
      e.employee_code, e.first_name || ' ' || e.last_name AS employee_name,
      COALESCE(ue.first_name || ' ' || ue.last_name, 'System') AS approver_name
    FROM leave_requests lr
    LEFT JOIN leave_types lt ON lr.leave_type_id = lt.id
    LEFT JOIN employees e ON lr.employee_id = e.id
    LEFT JOIN employees ue ON lr.approved_by = ue.user_id
    ${whereClause}
    ORDER BY lr.created_at DESC
    LIMIT $${param} OFFSET $${param + 1}
  `;
  values.push(limit, offset);

  const countQ = `
    SELECT COUNT(*) AS total
    FROM leave_requests lr
    LEFT JOIN employees e ON lr.employee_id = e.id
    ${whereClause}
  `;

  const [countR, dataR] = await Promise.all([
    db.query(countQ, values.slice(0, param - 1)),
    db.query(dataQ, values)
  ]);

  return {
    leaves: dataR.rows,
    pagination: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total: parseInt(countR.rows[0].total, 10),
      totalPages: Math.ceil(parseInt(countR.rows[0].total, 10) / limit)
    }
  };
};

exports.getLeaveById = async (id, reqUser) => {
  const { rows } = await db.query(`
    SELECT 
      lr.*, 
      lt.leave_code, lt.leave_name,
      e.employee_code, e.first_name || ' ' || e.last_name AS employee_name,
      COALESCE(ue.first_name || ' ' || ue.last_name, 'System') AS approver_name,
      e.company_id, e.branch_id
    FROM leave_requests lr 
    LEFT JOIN leave_types lt ON lr.leave_type_id = lt.id 
    LEFT JOIN employees e ON lr.employee_id = e.id
    LEFT JOIN employees ue ON lr.approved_by = ue.user_id
    WHERE lr.id = $1 AND lr.deleted_at IS NULL
  `, [id]);
  if (rows.length === 0) throw new AppError('Leave request not found', 404);
  const leave = rows[0];
  await assertLeaveTenantAccess(leave, reqUser);
  return leave;
};

exports.updateLeave = async (id, data, updatedBy, reqUser) => {
  const existing = await this.getLeaveById(id, reqUser);
  if (existing.status !== 'pending') throw new AppError('Only pending requests can be updated', 400);

  const fields = ['from_date', 'to_date', 'reason'];
  const updates = [];
  const values = [];
  let param = 1;
  fields.forEach(f => {
    const camel = f.replace(/_([a-z])/g, g => g[1].toUpperCase());
    if (data[camel] !== undefined) {
      updates.push(`${f} = $${param}`);
      values.push(data[camel]);
      param++;
    }
  });

  if (updates.length > 0) {
    const from = data.fromDate || existing.from_date;
    const to = data.toDate || existing.to_date;
    if (new Date(to) < new Date(from)) throw new AppError('toDate cannot be earlier than fromDate', 400);
    const totalDays = daysBetweenInclusive(from, to);
    updates.push(`total_days = $${param}`);
    values.push(totalDays);
    param++;

    updates.push(`updated_by = $${param}`);
    values.push(updatedBy);
    param++;
    updates.push(`updated_at = CURRENT_TIMESTAMP`);

    const q = `UPDATE leave_requests SET ${updates.join(', ')} WHERE id = $${param} RETURNING *`;
    values.push(id);
    const { rows } = await db.query(q, values);
    return rows[0];
  }

  return existing;
};

exports.updateLeaveStatus = async (id, status, approverId, req) => {
  const { rows } = await db.query('SELECT * FROM leave_requests WHERE id = $1 AND deleted_at IS NULL', [id]);
  if (rows.length === 0) throw new AppError('Leave request not found', 404);
  const existing = rows[0];

  if (req?.user) {
    await assertLeaveTenantAccess(existing, req.user);
  }

  if (!['approved','rejected','pending','cancelled','cancellation_requested'].includes(status)) throw new AppError('Invalid status', 400);

  if (!existing.is_emergency && (status === 'approved' || status === 'rejected')) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const fromDate = new Date(existing.from_date);
    fromDate.setHours(0, 0, 0, 0);
    if (today.getTime() >= fromDate.getTime()) {
      throw new AppError('Normal leaves must be approved or rejected at least 1 day before the leave date.', 400);
    }
  }

  const approvedAt = status === 'approved' ? new Date() : null;
  const approvedBy = approverId;
  const roleName = req?.user?.role_name || req?.user?.role || 'Manager';

  const client = await db.pool.connect();
  let res;
  try {
    await client.query('BEGIN');
    
    const q = `
      UPDATE leave_requests
      SET status = $1, approved_by = $2, approved_at = $3, updated_by = $4, updated_at = CURRENT_TIMESTAMP, approved_by_role = $5
      WHERE id = $6
      RETURNING *
    `;
    const values = [status, approvedBy, approvedAt, approverId, roleName, id];
    res = await client.query(q, values);

    // Insert history
    const action = status === 'approved' ? 'Approved' : (status === 'rejected' ? 'Rejected' : 'Pending');
    const remarks = req?.body?.rejection_reason || req?.body?.remarks || `Leave ${status}`;
    
    if (status === 'approved' || status === 'rejected') {
      await client.query(`
        INSERT INTO leave_approval_history (leave_id, action, action_by, action_by_role, remarks)
        VALUES ($1, $2, $3, $4, $5)
      `, [id, action, approverId, roleName, remarks]);
    }

    if (status === 'rejected' && req?.body?.rejection_reason) {
      await client.query(`UPDATE leave_requests SET rejection_reason = $1 WHERE id = $2`, [req.body.rejection_reason, id]);
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  
  // Trigger notification for the employee
  try {
    const notificationService = require('../notification/notification.service');
    const empQ = `SELECT u.id as user_id, u.role_id, r.name as role_name, u.company_id FROM employees e JOIN users u ON e.user_id = u.id JOIN roles r ON u.role_id = r.id WHERE e.id = $1`;
    const empRes = await db.query(empQ, [existing.employee_id]);
    if (empRes.rows.length > 0) {
      const empUser = empRes.rows[0];
      await notificationService.sendNotification({
        companyId: empUser.company_id,
        recipientId: empUser.user_id,
        recipientRole: empUser.role_name,
        module: 'LEAVE',
        notificationType: status === 'approved' ? 'LEAVE_APPROVED' : 'LEAVE_REJECTED',
        data: { status: status },
        relatedModule: 'leave_requests',
        relatedModuleId: id
      });
    }
  } catch (err) {
    console.error('Failed to send leave notification:', err);
  }

  if (req && req.user) {
    const actionName = status === 'approved' ? 'Approve Leave' : 'Reject Leave';
    auditService.logEvent(req.user, 'Leave Management', actionName, `LR-${id}`, existing, res.rows[0], 'Success', req);
  }

  return res.rows[0];
};

exports.cancelLeave = async (id, reqUser) => {
  const existing = await this.getLeaveById(id, reqUser);

  if (existing.is_emergency) {
    throw new AppError('Emergency leaves cannot be cancelled by the employee.', 400);
  }

  if (existing.status === 'cancelled' || existing.status === 'rejected') {
    throw new AppError('Leave is already cancelled or rejected.', 400);
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const fromDate = new Date(existing.from_date);
  fromDate.setHours(0, 0, 0, 0);

  if (today.getTime() >= fromDate.getTime()) {
    throw new AppError('You cannot cancel a leave that has already started or passed.', 400);
  }

  let newStatus = 'cancelled';
  let remarks = 'Leave cancelled by employee';

  if (existing.status === 'approved') {
    // If already approved, request cancellation from admin
    newStatus = 'cancellation_requested';
    remarks = 'Cancellation requested by employee for an approved leave';
  }

  const client = await db.pool.connect();
  let res;
  try {
    await client.query('BEGIN');
    
    const q = `
      UPDATE leave_requests
      SET status = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP
      WHERE id = $3
      RETURNING *
    `;
    const values = [newStatus, reqUser.id, id];
    res = await client.query(q, values);

    // Insert history
    await client.query(`
      INSERT INTO leave_approval_history (leave_id, action, action_by, action_by_role, remarks)
      VALUES ($1, $2, $3, $4, $5)
    `, [id, newStatus === 'cancelled' ? 'Cancelled' : 'Cancellation Requested', reqUser.id, reqUser.role || 'Employee', remarks]);

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }

  // Trigger notification for the admin if cancellation requested
  if (newStatus === 'cancellation_requested') {
    try {
      const notificationService = require('../notification/notification.service');
      // Admin notification mechanism depends on existing systems, typically send to Admin role
      await notificationService.sendNotification({
        companyId: existing.company_id,
        recipientRole: 'Admin',
        module: 'Leave',
        notificationType: 'Leave Cancellation Requested',
        data: { employeeName: existing.employee_name },
        relatedModule: 'leave_requests',
        relatedModuleId: id
      });
    } catch (err) {
      console.error('Failed to send leave cancellation notification:', err);
    }
  }

  return res.rows[0];
};

exports.getSummary = async (query = {}, reqUser) => {
  const values = [];
  let param = 1;
  let conditions = ['lr.deleted_at IS NULL'];

  const role = normalizeRole(reqUser?.role);
  const management = isManagement(role);

  if (query.employeeId) {
    conditions.push(`lr.employee_id = $${param}`);
    values.push(query.employeeId);
    param++;
  } else if (!management && reqUser) {
    const empId = reqUser.employee_id || await getEmpIdForUser(reqUser.id);
    if (!empId) {
      return { total: 0, pending: 0, approved: 0, rejected: 0 };
    }
    conditions.push(`lr.employee_id = $${param}`);
    values.push(empId);
    param++;
  }

  let joinEmployees = '';
  if (management && !isSuperAdmin(role) && reqUser?.company_id) {
    joinEmployees = 'JOIN employees e ON lr.employee_id = e.id';
    conditions.push(`e.company_id = $${param}`);
    values.push(reqUser.company_id);
    param++;
    if (isBranchAdmin(role) && reqUser.branch_id) {
      conditions.push(`e.branch_id = $${param}`);
      values.push(reqUser.branch_id);
      param++;
    }
  }

  const whereClause = 'WHERE ' + conditions.join(' AND ');

  const q = `
    SELECT
      COUNT(*)::INT AS total,
      COUNT(*) FILTER (WHERE lr.status = 'pending')::INT AS pending,
      COUNT(*) FILTER (WHERE lr.status = 'approved')::INT AS approved,
      COUNT(*) FILTER (WHERE lr.status = 'rejected')::INT AS rejected
    FROM leave_requests lr
    ${joinEmployees}
    ${whereClause}
  `;
  const { rows } = await db.query(q, values);
  return rows[0];
};

exports.getLeaveBalances = async (employeeId) => {
  // Get generic leave limits
  let maxPaidLeaves = 0;
  const policyRes = await db.query('SELECT max_paid_leaves FROM attendance_policy_settings ORDER BY created_at DESC LIMIT 1');
  if (policyRes.rows.length > 0) {
    maxPaidLeaves = policyRes.rows[0].max_paid_leaves || 0;
  }

  // Get the company of this employee first, for scoping leave types
  const empRes = await db.query('SELECT company_id FROM employees WHERE id = $1 AND deleted_at IS NULL', [employeeId]);
  const companyId = empRes.rows[0]?.company_id;

  // Get CO leave type id safely (scoped to company)
  let coLeaveTypeId = null;
  if (companyId) {
    const coRes = await db.query("SELECT id FROM leave_types WHERE leave_code = 'CO' AND company_id = $1 LIMIT 1", [companyId]);
    coLeaveTypeId = coRes.rows[0]?.id || null;
  }

  // Get used generic paid leaves for the current year
  const startOfYear = new Date(new Date().getFullYear(), 0, 1).toISOString();
  const endOfYear = new Date(new Date().getFullYear(), 11, 31).toISOString();
  
  let takenPaidRes;
  if (coLeaveTypeId) {
    takenPaidRes = await db.query(`
      SELECT COALESCE(SUM(paid_days), 0) as taken
      FROM leave_requests
      WHERE employee_id = $1 AND status = 'approved' AND deleted_at IS NULL
      AND from_date >= $2 AND from_date <= $3
      AND leave_type_id != $4
    `, [employeeId, startOfYear, endOfYear, coLeaveTypeId]);
  } else {
    takenPaidRes = await db.query(`
      SELECT COALESCE(SUM(paid_days), 0) as taken
      FROM leave_requests
      WHERE employee_id = $1 AND status = 'approved' AND deleted_at IS NULL
      AND from_date >= $2 AND from_date <= $3
    `, [employeeId, startOfYear, endOfYear]);
  }
  
  const genericPaidTaken = parseFloat(takenPaidRes.rows[0].taken);
  const genericPaidBalance = Math.max(0, maxPaidLeaves - genericPaidTaken);

  // Get Comp-Off balance
  const earnedCoRes = await db.query(`
    SELECT COALESCE(SUM(days_earned), 0) as total_earned
    FROM comp_off_credits
    WHERE employee_id = $1 AND status = 'approved' AND expires_at >= CURRENT_DATE
  `, [employeeId]);
  
  let usedCoTotal = 0;
  if (coLeaveTypeId) {
    const usedCoRes = await db.query(`
      SELECT COALESCE(SUM(total_days), 0) as total_used
      FROM leave_requests
      WHERE employee_id = $1 
      AND leave_type_id = $2
      AND status IN ('approved', 'pending') AND deleted_at IS NULL
    `, [employeeId, coLeaveTypeId]);
    usedCoTotal = parseFloat(usedCoRes.rows[0].total_used);
  }

  const coBalance = parseFloat(earnedCoRes.rows[0].total_earned) - usedCoTotal;

  return {
    paid_leave_balance: genericPaidBalance,
    paid_leave_taken: genericPaidTaken,
    paid_leave_total: maxPaidLeaves,
    comp_off_balance: Math.max(0, coBalance),
    comp_off_earned: parseFloat(earnedCoRes.rows[0].total_earned),
    comp_off_used: usedCoTotal
  };
};

exports.getMonthlyLeaveBalances = async (employeeId, year) => {
  const targetYear = parseInt(year, 10) || new Date().getFullYear();
  
  // Get generic leave limits
  let maxPaidLeaves = 0;
  const policyRes = await db.query('SELECT max_paid_leaves FROM attendance_policy_settings ORDER BY created_at DESC LIMIT 1');
  if (policyRes.rows.length > 0) {
    maxPaidLeaves = policyRes.rows[0].max_paid_leaves || 0;
  }

  // Assuming max_paid_leaves is the monthly credit
  const startOfYear = new Date(targetYear, 0, 1).toISOString();
  const endOfYear = new Date(targetYear, 11, 31, 23, 59, 59).toISOString();

  // Get the CO leave type id scoped to this employee's company
  const empCompRes = await db.query('SELECT company_id FROM employees WHERE id = $1 AND deleted_at IS NULL', [employeeId]);
  const empCompanyId = empCompRes.rows[0]?.company_id;
  let coLeaveTypeId = null;
  if (empCompanyId) {
    const coRes = await db.query("SELECT id FROM leave_types WHERE leave_code = 'CO' AND company_id = $1 LIMIT 1", [empCompanyId]);
    coLeaveTypeId = coRes.rows[0]?.id || null;
  }

  // Get all taken generic paid leaves in this year
  let takenPaidRes;
  if (coLeaveTypeId) {
    takenPaidRes = await db.query(`
      SELECT 
        EXTRACT(MONTH FROM from_date) as month,
        SUM(paid_days) as taken
      FROM leave_requests
      WHERE employee_id = $1 AND status = 'approved' AND deleted_at IS NULL
      AND from_date >= $2 AND from_date <= $3
      AND leave_type_id != $4
      GROUP BY EXTRACT(MONTH FROM from_date)
    `, [employeeId, startOfYear, endOfYear, coLeaveTypeId]);
  } else {
    takenPaidRes = await db.query(`
      SELECT 
        EXTRACT(MONTH FROM from_date) as month,
        SUM(paid_days) as taken
      FROM leave_requests
      WHERE employee_id = $1 AND status = 'approved' AND deleted_at IS NULL
      AND from_date >= $2 AND from_date <= $3
      GROUP BY EXTRACT(MONTH FROM from_date)
    `, [employeeId, startOfYear, endOfYear]);
  }

  // Get earned Comp-Offs in this year
  const earnedCoRes = await db.query(`
    SELECT 
      EXTRACT(MONTH FROM worked_date) as month,
      SUM(days_earned) as earned
    FROM comp_off_credits
    WHERE employee_id = $1 AND status = 'approved' 
    AND worked_date >= $2 AND worked_date <= $3
    GROUP BY EXTRACT(MONTH FROM worked_date)
  `, [employeeId, startOfYear, endOfYear]);

  // Get taken Comp-Offs in this year
  let takenCoRes = { rows: [] };
  if (coLeaveTypeId) {
    takenCoRes = await db.query(`
      SELECT 
        EXTRACT(MONTH FROM from_date) as month,
        SUM(total_days) as taken
      FROM leave_requests
      WHERE employee_id = $1 AND status = 'approved' AND deleted_at IS NULL
      AND from_date >= $2 AND from_date <= $3
      AND leave_type_id = $4
      GROUP BY EXTRACT(MONTH FROM from_date)
    `, [employeeId, startOfYear, endOfYear, coLeaveTypeId]);
  }

  const takenByMonth = {};
  const earnedCoByMonth = {};
  
  takenPaidRes.rows.forEach(row => {
    takenByMonth[parseInt(row.month, 10)] = parseFloat(row.taken);
  });
  takenCoRes.rows.forEach(row => {
    const month = parseInt(row.month, 10);
    takenByMonth[month] = (takenByMonth[month] || 0) + parseFloat(row.taken);
  });
  
  earnedCoRes.rows.forEach(row => {
    earnedCoByMonth[parseInt(row.month, 10)] = parseFloat(row.earned);
  });

  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const monthlyBalances = [];

  let totalAccrued = 0;
  let totalTaken = 0;

  for (let i = 0; i < 12; i++) {
    const monthNum = i + 1;
    const taken = takenByMonth[monthNum] || 0;
    const coEarnedThisMonth = earnedCoByMonth[monthNum] || 0;
    
    // Monthly model: credit maxPaidLeaves every single month
    // Plus any comp-offs earned in this specific month
    const accruedThisMonth = maxPaidLeaves + coEarnedThisMonth;

    // Balance does NOT carry over in this model (encashed at month end)
    const closingBalance = Math.max(0, accruedThisMonth - taken);

    totalAccrued += accruedThisMonth;
    totalTaken += taken;

    monthlyBalances.push({
      monthName: months[i],
      monthNumber: monthNum,
      accrued: accruedThisMonth,
      taken: taken,
      closingBalance: closingBalance
    });
  }

  // The current balance is just the current month's closing balance
  const currentMonthNum = new Date().getMonth() + 1;
  const currentMonthData = monthlyBalances.find(m => m.monthNumber === currentMonthNum);

  return {
    year: targetYear,
    totalAccrued,
    totalTaken,
    currentBalance: currentMonthData ? currentMonthData.closingBalance : 0,
    monthly: monthlyBalances
  };
};
