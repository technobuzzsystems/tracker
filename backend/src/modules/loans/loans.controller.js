const loansService = require('./loans.service');
const catchAsync = require('../../utils/catchAsync');
const AppError = require('../../utils/AppError');

exports.getPolicies = catchAsync(async (req, res, next) => {
  const policies = await loansService.getPolicies(req.user.company_id);
  res.status(200).json({ success: true, data: policies });
});

exports.createPolicy = catchAsync(async (req, res, next) => {
  const policy = await loansService.createPolicy(req.user.company_id, req.body);
  res.status(201).json({ success: true, data: policy });
});

exports.updatePolicy = catchAsync(async (req, res, next) => {
  const policy = await loansService.updatePolicy(req.params.id, req.user.company_id, req.body);
  res.status(200).json({ success: true, data: policy });
});

exports.deletePolicy = catchAsync(async (req, res, next) => {
  await loansService.deletePolicy(req.params.id, req.user.company_id);
  res.status(204).send();
});

exports.getTypes = catchAsync(async (req, res, next) => {
  const types = await loansService.getTypes(req.user.company_id);
  res.status(200).json({ success: true, data: types });
});

exports.createType = catchAsync(async (req, res, next) => {
  const type = await loansService.createType(req.user.company_id, req.body);
  const auditService = require('../audit/audit.service');
  auditService.logEvent(req.user, 'Loan Management', 'Create Loan Policy', type.name, null, type, 'Success', req);
  res.status(201).json({ success: true, data: type });
});

exports.updateType = catchAsync(async (req, res, next) => {
  const type = await loansService.updateType(req.params.id, req.user.company_id, req.body);
  res.status(200).json({ success: true, data: type });
});

exports.deleteType = catchAsync(async (req, res, next) => {
  await loansService.deleteType(req.params.id, req.user.company_id);
  res.status(204).send();
});

exports.applyLoan = catchAsync(async (req, res, next) => {
  const { isManagement } = require('../../utils/roleUtils');
  let employeeId = req.user.employee_id;

  // Only management may apply on behalf of another employee
  if (isManagement(req.user.role) && req.body.employee_id) {
    employeeId = req.body.employee_id;
  }

  if (!employeeId) throw new AppError('Employee ID is required', 400);
  if (!req.user.company_id) throw new AppError('User is not assigned to a company', 400);

  const loan = await loansService.applyLoan(req.user.company_id, employeeId, req.body);
  const auditService = require('../audit/audit.service');
  auditService.logEvent(req.user, 'Loan Management', 'Apply Loan', `Amount: ₹${loan.principal_amount}`, null, loan, 'Success', req);
  res.status(201).json({ success: true, data: loan });
});

exports.getLoans = catchAsync(async (req, res, next) => {
  if (!req.user.company_id) throw new AppError('User is not assigned to a company', 400);
  const loans = await loansService.getLoans(req.user.company_id);
  res.status(200).json({ success: true, data: loans });
});

exports.getLoanHistory = catchAsync(async (req, res, next) => {
  const { isManagement } = require('../../utils/roleUtils');
  let employeeId = req.user.employee_id;
  if (isManagement(req.user.role) && req.query.employee_id) {
    employeeId = req.query.employee_id;
  }
  if (!employeeId) throw new AppError('Employee ID is required', 400);
  if (!req.user.company_id) throw new AppError('User is not assigned to a company', 400);
  const history = await loansService.getLoanHistory(req.user.company_id, employeeId);
  res.status(200).json({ success: true, data: history });
});

exports.approveLoan = catchAsync(async (req, res, next) => {
  if (!req.user.company_id) throw new AppError('User is not assigned to a company', 400);
  const loan = await loansService.approveLoan(req.params.id, req.user.id, req.user.company_id);
  const auditService = require('../audit/audit.service');
  auditService.logEvent(req.user, 'Loan Management', 'Approve Loan', `Loan ID: ${loan.id} (₹${loan.principal_amount})`, null, loan, 'Success', req);
  res.status(200).json({ success: true, data: loan });
});

exports.rejectLoan = catchAsync(async (req, res, next) => {
  if (!req.user.company_id) throw new AppError('User is not assigned to a company', 400);
  const loan = await loansService.rejectLoan(req.params.id, req.user.id, req.user.company_id);
  const auditService = require('../audit/audit.service');
  auditService.logEvent(req.user, 'Loan Management', 'Reject Loan', `Loan ID: ${loan.id} (₹${loan.principal_amount})`, null, loan, 'Success', req);
  res.status(200).json({ success: true, data: loan });
});
