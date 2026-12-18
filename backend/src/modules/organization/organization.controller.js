const organizationService = require('./organization.service');
const catchAsync = require('../../utils/catchAsync');

exports.getRoles = catchAsync(async (req, res) => {
  const roles = await organizationService.getRoles();
  res.status(200).json({
    success: true,
    message: 'Roles retrieved successfully',
    data: roles,
  });
});

exports.getDepartments = catchAsync(async (req, res) => {
  const userCtx = { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id };
  const departments = await organizationService.getDepartments(userCtx);
  res.status(200).json({
    success: true,
    message: 'Departments retrieved successfully',
    data: departments,
  });
});

exports.getDesignations = catchAsync(async (req, res) => {
  const userCtx = { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id };
  const designations = await organizationService.getDesignations(userCtx);
  res.status(200).json({
    success: true,
    message: 'Designations retrieved successfully',
    data: designations,
  });
});
