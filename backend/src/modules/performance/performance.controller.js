const performanceService = require('./performance.service');
const catchAsync = require('../../utils/catchAsync');

exports.createCycle = catchAsync(async (req, res, next) => {
  let companyId = ['SUPER_ADMIN', 'Admin'].includes(req.user.role) ? req.body.companyId : req.user.company_id;
  if (!companyId && ['SUPER_ADMIN', 'Admin'].includes(req.user.role)) {
    const db = require('../../config/database');
    const { rows } = await db.query('SELECT id FROM companies LIMIT 1');
    companyId = rows[0]?.id;
  }
  const cycle = await performanceService.createCycle({ ...req.body, companyId }, req.user.id);
  res.status(201).json({ status: 'success', data: { cycle } });
});

exports.getAllCycles = catchAsync(async (req, res, next) => {
  let companyId = ['SUPER_ADMIN', 'Admin'].includes(req.user.role) ? req.query.companyId : req.user.company_id;
  if (!companyId && ['SUPER_ADMIN', 'Admin'].includes(req.user.role)) {
    const db = require('../../config/database');
    const { rows } = await db.query('SELECT id FROM companies LIMIT 1');
    companyId = rows[0]?.id;
  }
  const cycles = await performanceService.getAllCycles(companyId);
  res.status(200).json({ status: 'success', data: { cycles } });
});

exports.createKPI = catchAsync(async (req, res, next) => {
  let companyId = ['SUPER_ADMIN', 'Admin'].includes(req.user.role) ? req.body.companyId : req.user.company_id;
  if (!companyId && ['SUPER_ADMIN', 'Admin'].includes(req.user.role)) {
    const db = require('../../config/database');
    const { rows } = await db.query('SELECT id FROM companies LIMIT 1');
    companyId = rows[0]?.id;
  }
  const kpi = await performanceService.createKPI({ ...req.body, companyId }, req.user.id);
  res.status(201).json({ status: 'success', data: { kpi } });
});

exports.getAllKPIs = catchAsync(async (req, res, next) => {
  let companyId = ['SUPER_ADMIN', 'Admin'].includes(req.user.role) ? req.query.companyId : req.user.company_id;
  if (!companyId && ['SUPER_ADMIN', 'Admin'].includes(req.user.role)) {
    const db = require('../../config/database');
    const { rows } = await db.query('SELECT id FROM companies LIMIT 1');
    companyId = rows[0]?.id;
  }
  const kpis = await performanceService.getAllKPIs(companyId);
  res.status(200).json({ status: 'success', data: { kpis } });
});

exports.assignKPIs = catchAsync(async (req, res, next) => {
  // assigns KPIs to an employee for a cycle
  const result = await performanceService.assignKPIs(req.body, req.user.id);
  res.status(200).json({ status: 'success', data: result });
});

exports.getCompanyDashboard = catchAsync(async (req, res, next) => {
  let companyId = ['SUPER_ADMIN', 'Admin'].includes(req.user.role) ? req.query.companyId : req.user.company_id;
  if (!companyId && ['SUPER_ADMIN', 'Admin'].includes(req.user.role)) {
    const db = require('../../config/database');
    const { rows } = await db.query('SELECT id FROM companies LIMIT 1');
    companyId = rows[0]?.id;
  }
  const stats = await performanceService.getCompanyDashboard(companyId, req.query.cycleId);
  res.status(200).json({ status: 'success', data: stats });
});

exports.getCompanyPendingReviews = catchAsync(async (req, res, next) => {
  let companyId = ['SUPER_ADMIN', 'Admin'].includes(req.user.role) ? req.query.companyId : req.user.company_id;
  if (!companyId && ['SUPER_ADMIN', 'Admin'].includes(req.user.role)) {
    const db = require('../../config/database');
    const { rows } = await db.query('SELECT id FROM companies LIMIT 1');
    companyId = rows[0]?.id;
  }
  const reviews = await performanceService.getCompanyPendingReviews(companyId, req.query.cycleId);
  res.status(200).json({ status: 'success', data: { reviews } });
});

exports.submitFinalReview = catchAsync(async (req, res, next) => {
  // company admin approves rating
  const result = await performanceService.submitFinalReview(req.body, req.user.id);
  res.status(200).json({ status: 'success', data: result });
});

exports.getBranchDashboard = catchAsync(async (req, res, next) => {
  const stats = await performanceService.getBranchDashboard(req.user.branch_id, req.query.cycleId);
  res.status(200).json({ status: 'success', data: stats });
});

exports.getBranchEmployees = catchAsync(async (req, res, next) => {
  const employees = await performanceService.getBranchEmployees(req.user.branch_id, req.query.cycleId, req.user.id);
  res.status(200).json({ status: 'success', data: { employees } });
});

exports.getEmployeePerformanceDetails = catchAsync(async (req, res, next) => {
  const details = await performanceService.getEmployeePerformanceDetails(req.params.performanceId, req.user.branch_id);
  res.status(200).json({ status: 'success', data: details });
});

exports.submitBranchReview = catchAsync(async (req, res, next) => {
  const result = await performanceService.submitBranchReview(req.body, req.user.id);
  res.status(200).json({ status: 'success', data: result });
});

exports.getMyGoals = catchAsync(async (req, res, next) => {
  const goals = await performanceService.getMyGoals(req.user.id, req.query.cycleId);
  res.status(200).json({ status: 'success', data: { goals } });
});

exports.submitSelfReview = catchAsync(async (req, res, next) => {
  const result = await performanceService.submitSelfReview(req.user.id, req.body);
  res.status(200).json({ status: 'success', data: result });
});

exports.getMyPerformanceHistory = catchAsync(async (req, res, next) => {
  const history = await performanceService.getMyPerformanceHistory(req.user.id);
  res.status(200).json({ status: 'success', data: { history } });
});
