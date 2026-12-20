const designationService = require('./designation.service');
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

exports.createDesignation = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const designationData = req.body;
  const createdBy = req.user.id;

  const userCtx = { id: req.user.id, roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id };
  const newDesignation = await designationService.createDesignation(designationData, createdBy, userCtx);

  res.status(201).json({
    success: true,
    message: 'Designation created successfully',
    data: newDesignation,
  });
});

exports.getAllDesignations = catchAsync(async (req, res, next) => {
  const result = await designationService.getAllDesignations(req.query, { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id });

  res.status(200).json({
    success: true,
    message: 'Designations retrieved successfully',
    data: result,
  });
});

exports.getDesignation = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const designation = await designationService.getDesignationById(req.params.id, { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id });

  res.status(200).json({
    success: true,
    message: 'Designation retrieved successfully',
    data: designation,
  });
});

exports.updateDesignation = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const updatedDesignation = await designationService.updateDesignation(
    req.params.id,
    req.body,
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: 'Designation updated successfully',
    data: updatedDesignation,
  });
});

exports.deleteDesignation = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  await designationService.deleteDesignation(req.params.id, req.user.id, { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id });

  res.status(200).json({
    success: true,
    message: 'Designation deleted successfully',
    data: null,
  });
});
