const salaryStructureService = require('./salaryStructure.service');
const catchAsync = require('../../utils/catchAsync');
const AppError = require('../../utils/AppError');
const { validationResult } = require('express-validator');

const checkValidation = (req, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    next(
      new AppError(
        'Invalid input data: ' + errors.array().map((e) => e.msg).join(', '),
        400
      )
    );
    return true;
  }
  return false;
};

/**
 * POST /api/v1/employees/:id/salary-structure
 * Assign a salary structure to an employee.
 */
exports.assignSalaryStructure = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;

  const structure = await salaryStructureService.assignSalaryStructure(
    req.params.id,
    req.body,
    req.user.id
  );

  res.status(201).json({
    success: true,
    message: 'Salary structure assigned successfully',
    data: structure,
  });
});

/**
 * GET /api/v1/employees/:id/salary-structure
 * Retrieve the salary structure for an employee.
 */
exports.getSalaryStructure = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;

  const structure = await salaryStructureService.getSalaryStructure(
    req.params.id
  );

  res.status(200).json({
    success: true,
    message: 'Salary structure retrieved successfully',
    data: structure,
  });
});

/**
 * PATCH /api/v1/employees/:id/salary-structure
 * Update the salary structure for an employee.
 */
exports.updateSalaryStructure = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;

  const structure = await salaryStructureService.updateSalaryStructure(
    req.params.id,
    req.body,
    req.user.id
  );

  res.status(200).json({
    success: true,
    message: 'Salary structure updated successfully',
    data: structure,
  });
});
