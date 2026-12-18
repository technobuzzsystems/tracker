const companyService = require('./company.service');
const catchAsync = require('../../utils/catchAsync');

exports.createCompany = catchAsync(async (req, res, next) => {
  const company = await companyService.createCompany(req.body, req.user.id);
  res.status(201).json({
    status: 'success',
    data: { company }
  });
});

exports.getAllCompanies = catchAsync(async (req, res, next) => {
  const result = await companyService.getAllCompanies(req.query, req.user);
  res.status(200).json({
    status: 'success',
    data: result
  });
});

exports.getCompany = catchAsync(async (req, res, next) => {
  const company = await companyService.getCompanyById(req.params.id);
  res.status(200).json({
    status: 'success',
    data: { company }
  });
});

exports.updateCompany = catchAsync(async (req, res, next) => {
  const company = await companyService.updateCompany(req.params.id, req.body, req.user.id);
  res.status(200).json({
    status: 'success',
    data: { company }
  });
});

exports.deleteCompany = catchAsync(async (req, res, next) => {
  await companyService.deleteCompany(req.params.id, req.user.id);
  res.status(204).json({
    status: 'success',
    data: null
  });
});

exports.getPayslipSettings = catchAsync(async (req, res, next) => {
  const settings = await companyService.getPayslipSettings(req.user.company_id || null);
  res.status(200).json({
    success: true,
    data: settings
  });
});

exports.updatePayslipSettings = catchAsync(async (req, res, next) => {
  const settings = await companyService.updatePayslipSettings(req.user.company_id || null, req.body);
  res.status(200).json({
    success: true,
    data: settings
  });
});

exports.onboardCustomer = catchAsync(async (req, res) => {
  const result = await companyService.onboardCustomer(req.body, req.user.id);
  res.status(201).json({ success: true, data: result });
});

exports.toggleCompanyStatus = catchAsync(async (req, res) => {
  const { is_active } = req.body;
  const result = await companyService.toggleCompanyStatus(req.params.id, is_active, req.user.id);
  res.status(200).json({ success: true, data: result });
});
