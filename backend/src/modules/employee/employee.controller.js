const employeeService = require('./employee.service');
const employeeImportService = require('./employee.import.service');
const catchAsync = require('../../utils/catchAsync');
const AppError = require('../../utils/AppError');
const { validationResult } = require('express-validator');

const checkValidation = (req, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    const msg = 'Invalid input data: ' + errors.array().map(e => `${e.path || e.param}: ${e.msg}`).join(', ');
    console.error('[CreateEmployee Validation Error]', msg);
    next(new AppError(msg, 400));
    return true;
  }
  return false;
};

exports.createEmployee = catchAsync(async (req, res, next) => {
  console.log('[POST /employees] User:', req.user?.id, req.user?.role, 'Company:', req.user?.company_id, 'Branch:', req.user?.branch_id);
  console.log('[POST /employees] Body:', JSON.stringify(req.body));
  if (checkValidation(req, next)) return;
  const employeeData = req.body;
  const createdBy = req.user.id;

  const userCtx = { id: req.user.id, roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id };
  const newEmployee = await employeeService.createEmployee(employeeData, createdBy, userCtx, req);

  res.status(201).json({
    success: true,
    message: 'Employee created successfully',
    data: newEmployee,
  });
});

exports.getNextEmployeeCode = catchAsync(async (req, res, next) => {
  const companyId = req.query.companyId || req.user.company_id;
  const userCtx = { roleName: req.user.role, companyId, branchId: req.user.branch_id };
  const nextCode = await employeeService.generateNextEmployeeCode(userCtx);
  res.status(200).json({
    success: true,
    message: 'Next employee code retrieved successfully',
    data: { nextCode },
  });
});

exports.getAllEmployees = catchAsync(async (req, res, next) => {
  const userCtx = { id: req.user.id, roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id };
  const result = await employeeService.getAllEmployees(req.query, userCtx);

  res.status(200).json({
    success: true,
    message: 'Employees retrieved successfully',
    data: result,
  });
});

exports.getEmployee = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const userCtx = { id: req.user.id, roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id };
  const employee = await employeeService.getEmployeeById(req.params.id, userCtx);

  res.status(200).json({
    success: true,
    message: 'Employee retrieved successfully',
    data: employee,
  });
});

exports.updateEmployee = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const updatedEmployee = await employeeService.updateEmployee(
    req.params.id,
    req.body,
    req.user.id,
    req
  );

  res.status(200).json({
    success: true,
    message: 'Employee updated successfully',
    data: updatedEmployee,
  });
});

exports.deleteEmployee = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  await employeeService.deleteEmployee(req.params.id, req.user.id, { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id }, req);

  res.status(200).json({
    success: true,
    message: 'Employee deleted successfully',
    data: null,
  });
});

exports.downloadTemplate = (req, res, next) => {
  try {
    const buffer = employeeImportService.generateTemplate();
    res.setHeader('Content-Disposition', 'attachment; filename="employee-import-template.xlsx"');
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

  const result = await employeeImportService.previewImport(
    req.file.buffer,
    req.file.originalname,
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: 'Employee Excel file validated successfully',
    data: result,
  });
});

exports.confirmImport = catchAsync(async (req, res, next) => {
  const { importSessionId } = req.body;
  if (!importSessionId) {
    return next(new AppError('importSessionId is required', 400));
  }

  const result = await employeeImportService.confirmImport(importSessionId, req.user.id);

  res.status(200).json({
    success: true,
    message: 'Employees imported successfully',
    data: result,
  });
});

exports.getImportErrors = catchAsync(async (req, res, next) => {
  const { importSessionId } = req.params;
  const buffer = await employeeImportService.getImportErrors(importSessionId);

  res.setHeader('Content-Disposition', 'attachment; filename="employee-import-errors.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
});

exports.getImportHistory = catchAsync(async (req, res, next) => {
  const result = await employeeImportService.getImportHistory(req.query);

  res.status(200).json({
    success: true,
    message: 'Import history retrieved successfully',
    data: result,
  });
});



exports.approveEmployee = catchAsync(async (req, res, next) => {
  const updated = await employeeService.approveEmployee(req.params.id, {
    id: req.user.id,
    roleName: req.user.role,
    companyId: req.user.company_id
  });
  res.status(200).json({
    success: true,
    message: 'Employee approved successfully',
    data: updated
  });
});

exports.rejectEmployee = catchAsync(async (req, res, next) => {
  const updated = await employeeService.rejectEmployee(req.params.id, {
    id: req.user.id,
    roleName: req.user.role,
    companyId: req.user.company_id
  });
  res.status(200).json({
    success: true,
    message: 'Employee rejected successfully',
    data: updated
  });
});
