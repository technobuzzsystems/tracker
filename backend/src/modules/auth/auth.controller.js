const authService = require('./auth.service');
const catchAsync = require('../../utils/catchAsync');
const AppError = require('../../utils/AppError');
const { validationResult } = require('express-validator');

exports.login = catchAsync(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new AppError('Invalid input data', 400));
  }

  const { email, password } = req.body;

  if (!email || !password) {
    return next(new AppError('Please provide email and password', 400));
  }

  const result = await authService.login(email, password);

  res.status(200).json({
    success: true,
    message: 'Login successful',
    data: result
  });
});

exports.getMe = catchAsync(async (req, res, next) => {
  if (req.user?.is_field_tracker) {
    return res.status(200).json({
      success: true,
      message: 'Field employee profile retrieved successfully',
      data: {
        id: req.user.id,
        firstName: req.user.first_name,
        lastName: req.user.last_name,
        employeeCode: req.user.employee_code || null,
        email: req.user.email,
        trackerUsername: req.user.tracker_username || null,
        role: 'EMPLOYEE',
        roleRaw: 'Employee',
        company_id: req.user.company_id,
        companyName: req.user.company_name || null,
        branch_id: req.user.branch_id || null,
        branchName: req.user.branch_name || null,
        employee_id: req.user.employee_id,
        isFieldTracker: true,
        hasTrackerAdminAccess: false
      }
    });
  }

  const result = await authService.getMe(req.user.id);

  res.status(200).json({
    success: true,
    message: 'User profile retrieved successfully',
    data: result
  });
});

exports.updatePassword = catchAsync(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new AppError('Invalid input data', 400));
  }

  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    return next(new AppError('Please provide current and new password', 400));
  }

  await authService.updatePassword(req.user.id, currentPassword, newPassword);

  res.status(200).json({
    success: true,
    message: 'Password updated successfully',
    data: null
  });
});

exports.updateCredentials = catchAsync(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new AppError('Invalid input data', 400));
  }

  const { email, currentPassword, newPassword } = req.body;

  if (!currentPassword) {
    return next(new AppError('Please provide your current password', 400));
  }
  
  if (!email && !newPassword) {
    return next(new AppError('Please provide a new email or new password to update', 400));
  }

  await authService.updateCredentials(req.user.id, email, currentPassword, newPassword);

  res.status(200).json({
    success: true,
    message: 'Credentials updated successfully',
    data: null
  });
});
