const complianceService = require('./compliance.service');
const AppError = require('../../utils/AppError');

exports.generateEcrText = async (req, res, next) => {
  try {
    const { payMonth, payYear } = req.query;
    if (!payMonth || !payYear) {
      throw new AppError('payMonth and payYear are required', 400);
    }
    const ecrText = await complianceService.generateEcrText(payMonth, payYear, req.user?.companyId, req.user?.branchId);
    
    res.setHeader('Content-disposition', `attachment; filename=ECR_${payMonth}_${payYear}.txt`);
    res.setHeader('Content-type', 'text/plain');
    res.send(ecrText);
  } catch (err) {
    next(err);
  }
};

exports.getPfSummary = async (req, res, next) => {
  try {
    const { payMonth, payYear } = req.query;
    if (!payMonth || !payYear) {
      throw new AppError('payMonth and payYear are required', 400);
    }
    const summary = await complianceService.getPfSummary(payMonth, payYear, req.user?.companyId);
    res.status(200).json({ status: 'success', data: summary });
  } catch (err) {
    next(err);
  }
};

exports.getPfContributionReport = async (req, res, next) => {
  try {
    const { payMonth, payYear } = req.query;
    if (!payMonth || !payYear) {
      throw new AppError('payMonth and payYear are required', 400);
    }
    const report = await complianceService.getPfContributionReport(payMonth, payYear, req.user?.companyId);
    res.status(200).json({ status: 'success', data: report });
  } catch (err) {
    next(err);
  }
};

exports.createChallanHistory = async (req, res, next) => {
  try {
    const challan = await complianceService.createChallanHistory(req.body, req.user);
    res.status(201).json({ status: 'success', data: challan });
  } catch (err) {
    next(err);
  }
};

exports.getChallanHistory = async (req, res, next) => {
  try {
    const history = await complianceService.getChallanHistory(req.user);
    res.status(200).json({ status: 'success', data: history });
  } catch (err) {
    next(err);
  }
};
