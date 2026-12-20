const departmentService = require('./department.service');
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

exports.createDepartment = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const departmentData = req.body;
  const createdBy = req.user.id;

  const userCtx = { id: req.user.id, roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id };
  const newDepartment = await departmentService.createDepartment(departmentData, createdBy, userCtx);

  res.status(201).json({
    success: true,
    message: 'Department created successfully',
    data: newDepartment,
  });
});

exports.getAllDepartments = catchAsync(async (req, res, next) => {
  const result = await departmentService.getAllDepartments(req.query, { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id });

  res.status(200).json({
    success: true,
    message: 'Departments retrieved successfully',
    data: result,
  });
});

exports.getDepartment = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const department = await departmentService.getDepartmentById(req.params.id, { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id });

  res.status(200).json({
    success: true,
    message: 'Department retrieved successfully',
    data: department,
  });
});

exports.updateDepartment = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const updatedDepartment = await departmentService.updateDepartment(
    req.params.id,
    req.body,
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: 'Department updated successfully',
    data: updatedDepartment,
  });
});

exports.deleteDepartment = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  await departmentService.deleteDepartment(req.params.id, req.user.id, { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id });

  res.status(200).json({
    success: true,
    message: 'Department deleted successfully',
    data: null,
  });
});
