const branchService = require('./branch.service');
const catchAsync = require('../../utils/catchAsync');

exports.createBranch = catchAsync(async (req, res, next) => {
  // Default companyId to user's company_id if not explicitly provided by SUPER_ADMIN
  if (!req.body.companyId || req.user.role !== 'SUPER_ADMIN') {
    req.body.companyId = req.body.companyId || req.user.company_id;
  }
  
  const branch = await branchService.createBranch(req.body, req.user.id);
  res.status(201).json({
    status: 'success',
    data: { branch }
  });
});

exports.getAllBranches = catchAsync(async (req, res, next) => {
  const userCtx = { roleName: req.user.role, companyId: req.user.company_id };
  const result = await branchService.getAllBranches(req.query, userCtx);
  res.status(200).json({
    status: 'success',
    data: result
  });
});

exports.getBranch = catchAsync(async (req, res, next) => {
  const userCtx = { roleName: req.user.role, companyId: req.user.company_id };
  const branch = await branchService.getBranchById(req.params.id, userCtx);
  res.status(200).json({
    status: 'success',
    data: { branch }
  });
});

exports.updateBranch = catchAsync(async (req, res, next) => {
  const userCtx = { roleName: req.user.role, companyId: req.user.company_id };
  const branch = await branchService.updateBranch(req.params.id, req.body, req.user.id, userCtx);
  res.status(200).json({
    status: 'success',
    data: { branch }
  });
});

exports.deleteBranch = catchAsync(async (req, res, next) => {
  const userCtx = { roleName: req.user.role, companyId: req.user.company_id };
  await branchService.deleteBranch(req.params.id, req.user.id, userCtx);
  res.status(204).json({
    status: 'success',
    data: null
  });
});
