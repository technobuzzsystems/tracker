const attendanceService = require('./attendance.service');
const attendanceImportService = require('./attendance.import.service');
const attendanceMonthlySummaryService = require('./attendance_monthly_summary.service');
const db = require('../../config/database');
const catchAsync = require('../../utils/catchAsync');
const AppError = require('../../utils/AppError');
const { validationResult } = require('express-validator');

const checkValidation = (req, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    next(new AppError('Invalid input data: ' + errors.array().map(e => e.msg).join(', '), 400));
    return true;
  }
};

// --- CRUD Controllers ---

exports.getAllAttendance = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const result = await attendanceService.getAllAttendance(req.query, { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id, userId: req.user.id });
  res.status(200).json({
    success: true,
    message: 'Attendance records retrieved successfully',
    data: result,
  });
});

exports.getAttendanceById = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const record = await attendanceService.getAttendanceById(req.params.id, { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id });
  res.status(200).json({
    success: true,
    message: 'Attendance record retrieved successfully',
    data: record,
  });
});

exports.createAttendance = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const newRecord = await attendanceService.createAttendance(req.body, req.user.id, {
    roleName: req.user.role,
    companyId: req.user.company_id,
    branchId: req.user.branch_id,
  });
  
  // Emit real-time event
  const io = req.app.get('io');
  if (io) {
    // Notify the branch room or company room
    const employee = await db.query('SELECT company_id, branch_id FROM employees WHERE id = $1', [req.body.employeeId]);
    if (employee.rows.length > 0) {
      const { company_id, branch_id } = employee.rows[0];
      io.to(branch_id).emit('live_attendance', newRecord);
      io.to(company_id).emit('live_attendance', newRecord);
    }
  }

  res.status(201).json({
    success: true,
    message: 'Attendance record created successfully',
    data: newRecord,
  });
});

exports.updateAttendance = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const updatedRecord = await attendanceService.updateAttendance(req.params.id, req.body, req.user.id, {
    roleName: req.user.role,
    companyId: req.user.company_id,
    branchId: req.user.branch_id,
  });
  res.status(200).json({
    success: true,
    message: 'Attendance record updated successfully',
    data: updatedRecord,
  });
});

exports.deleteAttendance = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  await attendanceService.deleteAttendance(req.params.id, req.user.id);
  res.status(200).json({
    success: true,
    message: 'Attendance record deleted successfully',
    data: null,
  });
});

exports.getSummary = catchAsync(async (req, res, next) => {
  const summary = await attendanceService.getSummary({ roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id, userId: req.user.id });
  res.status(200).json({
    success: true,
    message: 'Attendance summary retrieved successfully',
    data: summary,
  });
});

exports.bulkApprove = catchAsync(async (req, res, next) => {
  const { ids } = req.body;
  if (!Array.isArray(ids) || ids.length === 0) {
    return next(new AppError('Please provide an array of attendance IDs to approve.', 400));
  }

  // Update all provided IDs to is_reviewed = true
  const query = `
    UPDATE attendance
    SET is_reviewed = true, updated_by = $1, updated_at = NOW()
    WHERE id = ANY($2::uuid[])
  `;
  
  await db.query(query, [req.user.id, ids]);

  res.status(200).json({
    success: true,
    message: 'Attendance records approved successfully'
  });
});

// --- Import Controllers ---

exports.downloadTemplate = (req, res, next) => {
  try {
    const buffer = attendanceImportService.generateTemplate();
    res.setHeader('Content-Disposition', 'attachment; filename="attendance-import-template.xlsx"');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.send(buffer);
  } catch (error) {
    next(error);
  }
};

exports.previewImport = catchAsync(async (req, res, next) => {
  if (!req.file) {
    return next(new AppError('No Excel file uploaded', 400));
  }
  const result = await attendanceImportService.previewImport(
    req.file.buffer, 
    req.file.originalname, 
    req.user.id
  );
  res.status(200).json({
    success: true,
    message: 'Attendance Excel file validated successfully',
    data: result,
  });
});

exports.confirmImport = catchAsync(async (req, res, next) => {
  const { importSessionId } = req.body;
  if (!importSessionId) {
    return next(new AppError('importSessionId is required', 400));
  }
  const result = await attendanceImportService.confirmImport(importSessionId, req.user.id);
  res.status(200).json({
    success: true,
    message: 'Attendance records imported successfully',
    data: result,
  });
});

exports.getImportErrors = catchAsync(async (req, res, next) => {
  const { importSessionId } = req.params;
  const buffer = await attendanceImportService.getImportErrors(importSessionId);
  res.setHeader('Content-Disposition', 'attachment; filename="attendance-import-errors.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
});

exports.getImportHistory = catchAsync(async (req, res, next) => {
  const result = await attendanceImportService.getImportHistory(req.query);
  res.status(200).json({
    success: true,
    message: 'Import history retrieved successfully',
    data: result,
  });
});

const {isSuperAdmin,isBranchAdmin}=require('../../utils/roleUtils');
function attendanceScope(user) {
  if(isSuperAdmin(user.role)) return {company:null,supervisor:null};
  if(!user.company_id) throw new AppError('Company access required.',403);
  return {company:user.company_id,supervisor:isBranchAdmin(user.role)&&!user.has_tracker_admin_access?user.id:null};
}

exports.getMonthlySummary = catchAsync(async (req, res, next) => {
  if (!req.query.month || !req.query.year) {
    return next(new AppError('month and year query parameters are required', 400));
  }
  const result = await attendanceMonthlySummaryService.getMonthlySummary(req.query,attendanceScope(req.user));
  res.status(200).json({
    success: true,
    message: 'Monthly attendance summary retrieved successfully',
    data: result,
  });
});

exports.verifyMonth = catchAsync(async (req, res, next) => {
  const { employeeId } = req.params;
  const { month, year } = req.body;

  if (!employeeId || !month || !year) {
    return next(new AppError('Please provide employeeId, month, and year', 400));
  }

  await require('../fieldOperations/integrity').ensure();
  const {company,supervisor}=attendanceScope(req.user);
  const result=await db.query(`UPDATE attendance a SET is_reviewed=true,updated_by=$6,updated_at=now()
    FROM employees e WHERE a.employee_id=e.id AND a.employee_id=$1 AND e.deleted_at IS NULL
      AND ($4::uuid IS NULL OR e.company_id=$4) AND ($5::uuid IS NULL OR e.created_by=$5)
      AND EXTRACT(MONTH FROM a.date)=$2 AND EXTRACT(YEAR FROM a.date)=$3
      AND a.deleted_at IS NULL AND a.field_state IS NULL AND (a.check_in IS NULL OR a.check_out IS NOT NULL)
      AND NOT a.is_reviewed`,[employeeId,month,year,company,supervisor,req.user.id]);

  res.status(200).json({
    success: true,
    message: 'Eligible entries verified. Resolve missing punches and field exceptions separately.',
    data: { updatedRows: result.rowCount }
  });
});

exports.getEmployeeDailyDetail = catchAsync(async (req, res, next) => {
  const { employeeId } = req.params;
  const { month, year } = req.query;
  if (!month || !year) {
    return next(new AppError('month and year query parameters are required', 400));
  }
  const result = await attendanceMonthlySummaryService.getEmployeeDailyDetail(employeeId, month, year,attendanceScope(req.user));
  res.status(200).json({
    success: true,
    message: 'Employee daily attendance detail retrieved successfully',
    data: result,
  });
});
