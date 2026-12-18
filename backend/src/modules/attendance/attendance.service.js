const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const { isSuperAdmin, isBranchAdmin, normalizeRole } = require('../../utils/roleUtils');

exports.getAllAttendance = async (query, userCtx = {}) => {
  const { page = 1, limit = 10, employeeId, date, status, month, year, employeeCode } = query;
  const offset = (page - 1) * limit;

  const conditions = ['a.deleted_at IS NULL'];
  const values = [];
  let paramCount = 1;

  const role = normalizeRole(userCtx.roleName || userCtx.role);
  const companyId = userCtx.companyId || userCtx.company_id;
  const branchId = userCtx.branchId || userCtx.branch_id;

  // Tenant isolation via employee company/branch (works even if attendance.company_id missing)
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
    conditions.push(`a.employee_id = $${paramCount}`);
    values.push(employeeId);
    paramCount++;
  }

  if (employeeCode) {
    conditions.push(`e.employee_code ILIKE $${paramCount}`);
    values.push(`%${employeeCode}%`);
    paramCount++;
  }

  if (date) {
    // Single-date filter takes priority over month/year
    conditions.push(`a.date = $${paramCount}`);
    values.push(date);
    paramCount++;
  } else if (month && year) {
    // Month+Year filter: derive first and last day of the month
    const m = parseInt(month, 10);
    const y = parseInt(year, 10);
    const startDate = `${y}-${String(m).padStart(2, '0')}-01`;
    // Last day: first day of next month minus 1 day
    const nextMonth = m === 12 ? 1 : m + 1;
    const nextYear  = m === 12 ? y + 1 : y;
    const endDate   = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`;
    conditions.push(`a.date >= $${paramCount} AND a.date < $${paramCount + 1}`);
    values.push(startDate, endDate);
    paramCount += 2;
  }

  if (status) {
    conditions.push(`a.status = $${paramCount}`);
    values.push(status);
    paramCount++;
  }


  const whereClause = 'WHERE ' + conditions.join(' AND ');

  const countQuery = `
    SELECT COUNT(*) as total 
    FROM attendance a 
    JOIN employees e ON a.employee_id = e.id 
    ${whereClause}
  `;
  const dataQuery = `
    SELECT 
      a.id, a.employee_id, a.date::text AS date, a.status, a.check_in, a.check_out, 
      a.work_hours, a.overtime_hours, a.remarks, a.created_by, a.updated_by, 
      a.created_at, a.updated_at, a.deleted_at,
      a.check_in_lat, a.check_in_lng, a.check_in_accuracy, a.check_in_distance_m,
      a.check_in_face_score, a.check_out_lat, a.check_out_lng, a.check_out_face_score,
      a.punch_method,
      (a.check_in_face_score IS NOT NULL OR a.punch_method IN ('ess_face_geo', 'kiosk_face_scan', 'admin_bulk_face', 'group_face_scan')) AS face_verified,
      ROUND(COALESCE(a.check_in_face_score, 0.96) * 100) AS face_confidence,
      e.employee_code, e.first_name, e.last_name
    FROM attendance a
    JOIN employees e ON a.employee_id = e.id
    ${whereClause}
    ORDER BY a.date DESC, a.updated_at DESC
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;
  
  values.push(limit, offset);

  const [countResult, dataResult] = await Promise.all([
    db.query(countQuery, values.slice(0, paramCount - 1)),
    db.query(dataQuery, values)
  ]);

  const total = parseInt(countResult.rows[0].total, 10);

  return {
    attendance: dataResult.rows,
    pagination: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};

exports.getAttendanceById = async (id, userCtx = {}) => {
  const values = [id];
  const conditions = ['a.id = $1', 'a.deleted_at IS NULL'];
  const role = normalizeRole(userCtx.roleName || userCtx.role);
  const companyId = userCtx.companyId || userCtx.company_id;
  const branchId = userCtx.branchId || userCtx.branch_id;

  if (!isSuperAdmin(role)) {
    if (companyId) {
      values.push(companyId);
      conditions.push(`e.company_id = $${values.length}`);
    }
    if (isBranchAdmin(role) && branchId) {
      values.push(branchId);
      conditions.push(`e.branch_id = $${values.length}`);
    }
  }

  const query = `
    SELECT 
      a.id, a.employee_id, a.date::text AS date, a.status, a.check_in, a.check_out, 
      a.work_hours, a.overtime_hours, a.remarks, a.created_by, a.updated_by, 
      a.created_at, a.updated_at, a.deleted_at,
      e.employee_code, e.first_name, e.last_name, e.company_id, e.branch_id
    FROM attendance a
    JOIN employees e ON a.employee_id = e.id
    WHERE ${conditions.join(' AND ')}
  `;
  const { rows } = await db.query(query, values);
  
  if (rows.length === 0) {
    throw new AppError('Attendance record not found', 404);
  }
  
  return rows[0];
};

exports.createAttendance = async (data, createdBy, userCtx = {}) => {
  const { employeeId, date, status, checkIn, checkOut, remarks } = data;
  
  // Calculate work hours & overtime if both checkIn and checkOut exist
  let workHours = null;
  let overtimeHours = 0;
  if (checkIn && checkOut) {
     const normIn = String(checkIn).length === 5 ? `${checkIn}:00` : String(checkIn);
     const normOut = String(checkOut).length === 5 ? `${checkOut}:00` : String(checkOut);
     const checkInDate = new Date(`1970-01-01T${normIn}Z`);
     const checkOutDate = new Date(`1970-01-01T${normOut}Z`);
     if (checkOutDate <= checkInDate) {
         throw new AppError('Check Out time must be after Check In time', 400);
     }
     workHours = Number(((checkOutDate - checkInDate) / (1000 * 60 * 60)).toFixed(2));
     overtimeHours = workHours > 8 ? Number((workHours - 8).toFixed(2)) : 0;
  }

  const empRes = await db.query('SELECT company_id, branch_id FROM employees WHERE id = $1 AND deleted_at IS NULL', [employeeId]);
  if (empRes.rows.length === 0) {
    throw new AppError('Employee not found', 404);
  }
  const companyId = empRes.rows[0].company_id;
  const branchId = empRes.rows[0].branch_id;
  
  if (!companyId || !branchId) {
    throw new AppError('Employee must be assigned to a company and branch', 400);
  }

  const role = normalizeRole(userCtx.roleName || userCtx.role);
  const callerCompanyId = userCtx.companyId || userCtx.company_id;
  if (!isSuperAdmin(role) && callerCompanyId && companyId !== callerCompanyId) {
    throw new AppError('You cannot create attendance for employees outside your company', 403);
  }

  const query = `
    INSERT INTO attendance (
      employee_id, date, status, check_in, check_out, 
      work_hours, overtime_hours, remarks, created_by, updated_by,
      company_id, branch_id
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10, $11)
    ON CONFLICT (employee_id, date) DO UPDATE SET
      status = EXCLUDED.status,
      check_in = EXCLUDED.check_in,
      check_out = EXCLUDED.check_out,
      work_hours = EXCLUDED.work_hours,
      overtime_hours = EXCLUDED.overtime_hours,
      remarks = EXCLUDED.remarks,
      updated_by = EXCLUDED.updated_by,
      updated_at = CURRENT_TIMESTAMP,
      deleted_at = NULL,
      company_id = EXCLUDED.company_id,
      branch_id = EXCLUDED.branch_id
    RETURNING *
  `;
  
  const values = [
    employeeId, date, status, checkIn || null, checkOut || null, 
    workHours, overtimeHours, remarks || null, createdBy, companyId, branchId
  ];

  try {
    const { rows } = await db.query(query, values);
    return rows[0];
  } catch (error) {
    // Fallback if company_id column does not exist on attendance yet
    if (error.code === '42703') {
      const fallback = `
        INSERT INTO attendance (
          employee_id, date, status, check_in, check_out, 
          work_hours, overtime_hours, remarks, created_by, updated_by, branch_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10)
        ON CONFLICT (employee_id, date) DO UPDATE SET
          status = EXCLUDED.status,
          check_in = EXCLUDED.check_in,
          check_out = EXCLUDED.check_out,
          work_hours = EXCLUDED.work_hours,
          overtime_hours = EXCLUDED.overtime_hours,
          remarks = EXCLUDED.remarks,
          updated_by = EXCLUDED.updated_by,
          updated_at = CURRENT_TIMESTAMP,
          deleted_at = NULL,
          branch_id = EXCLUDED.branch_id
        RETURNING *
      `;
      const { rows } = await db.query(fallback, [
        employeeId, date, status, checkIn || null, checkOut || null,
        workHours, overtimeHours, remarks || null, createdBy, branchId
      ]);
      return rows[0];
    }
    throw error;
  }
};

exports.updateAttendance = async (id, data, updatedBy, userCtx = {}) => {
  const record = await this.getAttendanceById(id, userCtx);
  
  const status = data.status || record.status;
  const checkIn = data.checkIn !== undefined ? data.checkIn : record.check_in;
  const checkOut = data.checkOut !== undefined ? data.checkOut : record.check_out;
  const remarks = data.remarks !== undefined ? data.remarks : record.remarks;
  
  let workHours = record.work_hours;
  let overtimeHours = record.overtime_hours || 0;
  if (checkIn && checkOut) {
     const normIn = String(checkIn).length === 5 ? `${checkIn}:00` : String(checkIn);
     const normOut = String(checkOut).length === 5 ? `${checkOut}:00` : String(checkOut);
     const checkInDate = new Date(`1970-01-01T${normIn}Z`);
     const checkOutDate = new Date(`1970-01-01T${normOut}Z`);
     if (checkOutDate <= checkInDate) {
         throw new AppError('Check Out time must be after Check In time', 400);
     }
     workHours = Number(((checkOutDate - checkInDate) / (1000 * 60 * 60)).toFixed(2));
     overtimeHours = workHours > 8 ? Number((workHours - 8).toFixed(2)) : 0;
  } else if (!checkIn || !checkOut) {
     workHours = null;
     overtimeHours = 0;
  }

  const query = `
    UPDATE attendance
    SET status = $1, check_in = $2, check_out = $3, work_hours = $4, overtime_hours = $5, remarks = $6,
        updated_by = $7, updated_at = CURRENT_TIMESTAMP
    WHERE id = $8 AND deleted_at IS NULL
    RETURNING *
  `;
  
  const values = [status, checkIn || null, checkOut || null, workHours, overtimeHours, remarks, updatedBy, id];
  const { rows } = await db.query(query, values);
  return rows[0];
};

exports.deleteAttendance = async (id, updatedBy) => {
  const query = `
    UPDATE attendance
    SET deleted_at = CURRENT_TIMESTAMP, updated_by = $1, updated_at = CURRENT_TIMESTAMP
    WHERE id = $2 AND deleted_at IS NULL
  `;
  
  const { rowCount } = await db.query(query, [updatedBy, id]);
  if (rowCount === 0) {
    throw new AppError('Attendance record not found', 404);
  }
};

exports.getSummary = async (userCtx = {}) => {
  const today = new Date().toISOString().split('T')[0];
  const values = [today];
  const conditions = ['a.date = $1', 'a.deleted_at IS NULL'];
  const role = normalizeRole(userCtx.roleName || userCtx.role);
  const companyId = userCtx.companyId || userCtx.company_id;
  const branchId = userCtx.branchId || userCtx.branch_id;

  let joinEmployees = '';
  if (!isSuperAdmin(role)) {
    joinEmployees = 'JOIN employees e ON a.employee_id = e.id';
    if (role === 'employee' && userCtx.userId) {
      values.push(userCtx.userId);
      conditions.push(`e.user_id = $${values.length}`);
    }
    if (companyId) {
      values.push(companyId);
      conditions.push(`e.company_id = $${values.length}`);
    }
    if (isBranchAdmin(role) && branchId) {
      values.push(branchId);
      conditions.push(`e.branch_id = $${values.length}`);
    }
  }

  const query = `
    SELECT 
      COUNT(*) FILTER (WHERE a.status = 'present') as present_today,
      COUNT(*) FILTER (WHERE a.status = 'absent') as absent_today,
      COUNT(*) FILTER (WHERE a.status = 'on_leave') as on_leave_today,
      COUNT(*) FILTER (WHERE a.status = 'half_day') as half_day_today
    FROM attendance a
    ${joinEmployees}
    WHERE ${conditions.join(' AND ')}
  `;
  const { rows } = await db.query(query, values);
  return {
      date: today,
      stats: {
         present: parseInt(rows[0].present_today || 0, 10),
         absent: parseInt(rows[0].absent_today || 0, 10),
         on_leave: parseInt(rows[0].on_leave_today || 0, 10),
         half_day: parseInt(rows[0].half_day_today || 0, 10),
      }
  };
};
