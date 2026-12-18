const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const catchAsync = require('../../utils/catchAsync');
const moment = require('moment-timezone');
const attendanceService = require('../attendance/attendance.service');

const TZ = process.env.TZ || 'Asia/Kolkata';

const getCurrentDateAndTime = (bodyOrQuery = {}) => {
  const m = moment().tz(TZ);
  const clientDate = bodyOrQuery.date;
  const clientTime = bodyOrQuery.time;
  const today = (typeof clientDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(clientDate))
    ? clientDate
    : m.format('YYYY-MM-DD');
  const now = (typeof clientTime === 'string' && /^\d{2}:\d{2}:\d{2}$/.test(clientTime))
    ? clientTime
    : m.format('HH:mm:ss');
  return { today, now };
};

exports.punchIn = catchAsync(async (req, res, next) => {
  const { employee_id, company_id, branch_id } = req.user;
  if (!employee_id) {
    return next(new AppError('No employee profile linked to this user.', 400));
  }

  const { today, now } = getCurrentDateAndTime(req.body);

  const { rows: existing } = await db.query(
    'SELECT id FROM attendance WHERE employee_id = $1 AND date = $2',
    [employee_id, today]
  );

  if (existing.length > 0) {
    return next(new AppError('Already punched in for today.', 400));
  }

  const { rows } = await db.query(
    `INSERT INTO attendance 
      (employee_id, company_id, branch_id, date, status, check_in, is_reviewed, created_by)
     VALUES ($1, $2, $3, $4, 'present', $5, false, $6)
     RETURNING *`,
    [employee_id, company_id, branch_id, today, now, req.user.id]
  );

  res.status(201).json({
    success: true,
    message: 'Punched in successfully',
    data: rows[0]
  });
});

exports.punchOut = catchAsync(async (req, res, next) => {
  const { employee_id } = req.user;
  if (!employee_id) {
    return next(new AppError('No employee profile linked to this user.', 400));
  }

  const { today, now } = getCurrentDateAndTime(req.body);

  const { rows: existing } = await db.query(
    'SELECT * FROM attendance WHERE employee_id = $1 AND date = $2',
    [employee_id, today]
  );

  if (existing.length === 0) {
    return next(new AppError('No punch in record found for today.', 400));
  }

  const record = existing[0];
  if (record.check_out) {
    return next(new AppError('Already punched out for today.', 400));
  }

  // Calculate work hours
  const checkInMoment = moment.tz(`${today} ${record.check_in}`, 'YYYY-MM-DD HH:mm:ss', TZ);
  const checkOutMoment = moment.tz(`${today} ${now}`, 'YYYY-MM-DD HH:mm:ss', TZ);
  const duration = moment.duration(checkOutMoment.diff(checkInMoment));
  const workHours = Math.max(0.01, duration.asHours()).toFixed(2);
  const hoursNum = Number(workHours);

  let newStatus = 'present';
  if (hoursNum < 4) {
    newStatus = 'absent';
  } else if (hoursNum < 7.5) {
    newStatus = 'half_day';
  }
  const overtimeHours = hoursNum > 8 ? (hoursNum - 8).toFixed(2) : 0;

  const { rows } = await db.query(
    `UPDATE attendance 
     SET check_out = $1, work_hours = $2, overtime_hours = $3, status = $4, is_reviewed = false, updated_by = $5, updated_at = NOW()
     WHERE id = $6
     RETURNING *`,
    [now, workHours, overtimeHours, newStatus, req.user.id, record.id]
  );

  res.status(200).json({
    success: true,
    message: 'Punched out successfully',
    data: rows[0]
  });
});

exports.getTodayStatus = catchAsync(async (req, res, next) => {
  const { employee_id } = req.user;
  if (!employee_id) {
    return next(new AppError('No employee profile linked to this user.', 400));
  }

  const { today } = getCurrentDateAndTime(req.query);
  const { rows } = await db.query(
    'SELECT * FROM attendance WHERE employee_id = $1 AND date = $2',
    [employee_id, today]
  );

  const record = rows[0] || null;
  res.status(200).json({
    success: true,
    data: {
      hasPunchedIn: !!record,
      hasPunchedOut: !!(record && record.check_out),
      checkIn: record?.check_in || null,
      checkOut: record?.check_out || null,
      status: record?.status || null,
      workHours: record?.work_hours || null
    }
  });
});

exports.getMyAttendance = catchAsync(async (req, res, next) => {
  const { employee_id } = req.user;
  
  // Use the admin attendance service for consistent payload structure
  const queryParams = { ...req.query, employeeId: employee_id };
  const data = await attendanceService.getAllAttendance(queryParams);

  res.status(200).json({
    success: true,
    data
  });
});

exports.getMyProfile = catchAsync(async (req, res, next) => {
  const { employee_id } = req.user;
  if (!employee_id) {
    return next(new AppError('No employee profile linked to this user.', 400));
  }

  const query = `
    SELECT 
      e.id, e.employee_code, e.first_name, e.last_name, e.gender, e.date_of_birth,
      e.contact_number, e.hire_date, e.joining_date, e.employment_type,
      e.salary_type, e.status, e.address, e.bank_account_number, e.bank_ifsc,
      e.bank_name, e.pan_number, e.aadhaar_number, e.pf_number, e.esi_number,
      u.email,
      r.name as role_name,
      d.name as department_name,
      des.title as designation_name,
      CONCAT(m.first_name, ' ', m.last_name) as reporting_manager
    FROM employees e
    LEFT JOIN users u ON e.user_id = u.id
    LEFT JOIN roles r ON u.role_id = r.id
    LEFT JOIN departments d ON e.department_id = d.id
    LEFT JOIN designations des ON e.designation_id = des.id
    LEFT JOIN employees m ON e.reporting_manager_id = m.id
    WHERE e.id = $1 AND e.deleted_at IS NULL
  `;
  const { rows } = await db.query(query, [employee_id]);
  if (rows.length === 0) return next(new AppError('Employee not found', 404));

  res.status(200).json({ success: true, data: rows[0] });
});

exports.getMyPayslips = catchAsync(async (req, res, next) => {
  const { employee_id } = req.user;
  if (!employee_id) {
    return next(new AppError('No employee profile linked to this user.', 400));
  }

  const { rows } = await db.query(
    `SELECT 
      p.id, p.gross_salary, p.total_deductions, p.net_salary, p.status,
      p.generated_at, p.shared_at,
      pr.pay_month, pr.pay_year
     FROM payslips p
     JOIN payroll_runs pr ON p.payroll_run_id = pr.id
     WHERE p.employee_id = $1 
       AND (p.is_shared = true OR pr.status = 'finalized') 
       AND p.deleted_at IS NULL
     ORDER BY pr.pay_year DESC, pr.pay_month DESC`,
    [employee_id]
  );

  res.status(200).json({ success: true, data: rows });
});

exports.getMyShift = catchAsync(async (req, res, next) => {
  const { id: userId } = req.user;

  const empRes = await db.query(
    'SELECT id FROM employees WHERE user_id=$1 AND deleted_at IS NULL LIMIT 1',
    [userId]
  );
  if (!empRes.rows[0]) {
    return next(new AppError('No employee record linked to this user.', 404));
  }

  const { rows } = await db.query(
    `SELECT es.*, s.name AS shift_name, s.start_time, s.end_time, s.shift_type,
            s.break_duration_minutes, s.weekly_off, s.grace_time_minutes,
            s.overtime_enabled, s.overtime_after_minutes
     FROM employee_shifts es
     JOIN shifts s ON es.shift_id = s.id
     WHERE es.employee_id = $1 AND es.is_active = true
     ORDER BY es.created_at DESC LIMIT 1`,
    [empRes.rows[0].id]
  );

  res.status(200).json({ success: true, data: rows[0] || null });
});
