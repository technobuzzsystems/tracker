const leaveTypeService = require('./leaveType.service');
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

exports.getAllLeaveTypes = catchAsync(async (req, res, next) => {
  const data = await leaveTypeService.getAllLeaveTypes(req.query);
  res.status(200).json({ success: true, message: 'Leave types retrieved successfully', data });
});

exports.getLeaveTypeById = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const data = await leaveTypeService.getLeaveTypeById(req.params.id);
  res.status(200).json({ success: true, message: 'Leave type retrieved successfully', data });
});

exports.createLeaveType = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const createdBy = req.user.id;
  const result = await leaveTypeService.createLeaveType(req.body, createdBy);
  res.status(201).json({ success: true, message: 'Leave type created successfully', data: result });
});

exports.updateLeaveType = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const updatedBy = req.user.id;
  const result = await leaveTypeService.updateLeaveType(req.params.id, req.body, updatedBy);
  res.status(200).json({ success: true, message: 'Leave type updated successfully', data: result });
});

exports.deleteLeaveType = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  await leaveTypeService.deleteLeaveType(req.params.id, req.user.id);
  res.status(200).json({ success: true, message: 'Leave type deleted successfully', data: null });
});
