const leaveService = require('./leave.service');
const notificationService = require('../notification/notification.service');
const catchAsync = require('../../utils/catchAsync');
const AppError = require('../../utils/AppError');
const { validationResult } = require('express-validator');

const checkValidation = (req, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    next(new AppError('Invalid input data: ' + errors.array().map(e => e.msg).join(', '), 400));
    return true;
  }
  return false;
};

exports.getAllLeaves = catchAsync(async (req, res, next) => {
  const data = await leaveService.getAllLeaves(req.query, req.user);
  res.status(200).json({ success: true, message: 'Leaves retrieved successfully', data });
});

exports.getLeaveById = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const data = await leaveService.getLeaveById(req.params.id, req.user);
  res.status(200).json({ success: true, message: 'Leave retrieved successfully', data });
});

exports.createLeave = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const createdBy = req.user.id;
  const result = await leaveService.createLeave({
    employeeId: req.body.employeeId,
    leaveTypeId: req.body.leaveTypeId,
    fromDate: req.body.fromDate,
    toDate: req.body.toDate,
    reason: req.body.reason,
    isEmergency: req.body.is_emergency || false,
    emergencyReason: req.body.emergency_reason || ''
  }, createdBy, req.user);

  // Trigger Notification for Branch Admin (only if pending)
  if (result.status === 'pending') {
    try {
      await notificationService.sendNotification({
        companyId: req.user.company_id,
        recipientId: null, // Depending on system, you'd send to HR/Branch Admin. Assuming null or specific role
        recipientRole: 'BRANCH_ADMIN', 
        module: 'Leave',
        notificationType: 'Leave Applied',
        data: { employeeName: req.user.first_name + ' ' + req.user.last_name, leaveType: result.leave_type_id }, 
        relatedModule: 'Leave',
        relatedModuleId: result.id
      });
    } catch (e) { console.error('Notification Error', e); }
  } else if (result.status === 'approved') {
    // For auto-approved emergency leave, notify the employee
    try {
      await notificationService.sendNotification({
        companyId: req.user.company_id,
        recipientId: result.employee_id,
        recipientRole: 'ESS',
        module: 'Leave',
        notificationType: 'Leave Approved',
        data: { status: 'approved' },
        relatedModule: 'Leave',
        relatedModuleId: result.id
      });
    } catch (e) { console.error('Notification Error', e); }
  }

  res.status(201).json({ success: true, message: 'Leave request created successfully', data: result });
});

exports.updateLeave = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const updatedBy = req.user.id;
  const result = await leaveService.updateLeave(req.params.id, req.body, updatedBy, req.user);
  res.status(200).json({ success: true, message: 'Leave updated successfully', data: result });
});

exports.updateLeaveStatus = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const { status } = req.body;
  if (!['approved', 'rejected', 'pending', 'cancelled', 'cancellation_requested'].includes(status)) {
    return next(new AppError('Invalid status value', 400));
  }
  const result = await leaveService.updateLeaveStatus(req.params.id, status, req.user.id, req);

  // Send real-time notification
  try {
    const notificationService = require('../notification/notification.service');
    await notificationService.sendNotification({
      companyId: result.company_id,
      recipientId: result.employee_id,
      recipientRole: 'ESS',
      module: 'Leave',
      notificationType: status === 'approved' ? 'Leave Approved' : (status === 'rejected' ? 'Leave Rejected' : (status === 'cancelled' ? 'Leave Cancellation Approved' : 'Leave Status Updated')),
      data: { status: status },
      relatedModule: 'leave_requests',
      relatedModuleId: result.id
    });
  } catch (err) {
    console.error('Failed to send real-time notification for leave update:', err);
  }

  res.status(200).json({ success: true, message: 'Leave status updated successfully', data: result });
});

exports.cancelLeave = catchAsync(async (req, res, next) => {
  const result = await leaveService.cancelLeave(req.params.id, req.user);
  res.status(200).json({ success: true, message: result.status === 'cancelled' ? 'Leave cancelled successfully' : 'Leave cancellation requested', data: result });
});

exports.getSummary = catchAsync(async (req, res, next) => {
  const data = await leaveService.getSummary(req.query, req.user);
  res.status(200).json({ success: true, message: 'Leave summary retrieved successfully', data });
});

exports.getLeaveBalances = catchAsync(async (req, res, next) => {
  // If employee requests their own balance
  let employeeId = req.user.employee_id;
  if (!employeeId) {
    const db = require('../../config/database');
    const empRes = await db.query('SELECT id FROM employees WHERE user_id = $1', [req.user.id]);
    if (empRes.rows.length > 0) employeeId = empRes.rows[0].id;
  }
  
  // If query provides employeeId (for managers/admins)
  if (req.query.employeeId) {
    employeeId = req.query.employeeId;
  }
  
  if (!employeeId) {
    return res.status(200).json({ success: true, message: 'No employee record found', data: null });
  }

  const data = await leaveService.getLeaveBalances(employeeId);
  res.status(200).json({ success: true, message: 'Leave balances retrieved successfully', data });
});

exports.getMonthlyLeaveBalances = catchAsync(async (req, res, next) => {
  let employeeId = req.user.employee_id;
  if (!employeeId) {
    const db = require('../../config/database');
    const empRes = await db.query('SELECT id FROM employees WHERE user_id = $1', [req.user.id]);
    if (empRes.rows.length > 0) employeeId = empRes.rows[0].id;
  }
  
  if (req.query.employeeId) {
    employeeId = req.query.employeeId;
  }
  
  if (!employeeId) {
    return res.status(200).json({ success: true, message: 'No employee record found', data: null });
  }

  const year = req.query.year || new Date().getFullYear();
  const data = await leaveService.getMonthlyLeaveBalances(employeeId, year);
  res.status(200).json({ success: true, message: 'Monthly leave balances retrieved successfully', data });
});
