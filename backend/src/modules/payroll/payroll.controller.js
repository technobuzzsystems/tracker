const payrollService = require('./payroll.service');
const payrollProcessingService = require('./payroll.processing.service');
const payrollPayslipService = require('./payroll.payslip.service');
const { generatePayslipPDF } = require('./payslip.pdf.generator');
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

exports.createPayrollRun = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const createdBy = req.user.id;
  const userCtx = { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id };
  const newPayrollRun = await payrollService.createPayrollRun(req.body, createdBy, userCtx);
  
  res.status(201).json({
    success: true,
    message: 'Payroll run created successfully',
    data: newPayrollRun,
  });
});

exports.getAllPayrollRuns = catchAsync(async (req, res, next) => {
  const result = await payrollService.getAllPayrollRuns(req.query, { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id });
  
  res.status(200).json({
    success: true,
    message: 'Payroll runs retrieved successfully',
    data: result,
  });
});

exports.getPayrollRunById = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const payrollRun = await payrollService.getPayrollRunById(req.params.id, { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id });
  
  res.status(200).json({
    success: true,
    message: 'Payroll run retrieved successfully',
    data: payrollRun,
  });
});

exports.updatePayrollRun = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const updatedBy = req.user.id;
  const userCtx = { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id };
  const updatedPayrollRun = await payrollService.updatePayrollRun(req.params.id, req.body, updatedBy, userCtx);
  
  res.status(200).json({
    success: true,
    message: 'Payroll run updated successfully',
    data: updatedPayrollRun,
  });
});

exports.deletePayrollRun = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const updatedBy = req.user.id;
  const userCtx = { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id };
  await payrollService.deletePayrollRun(req.params.id, updatedBy, userCtx);
  
  res.status(200).json({
    success: true,
    message: 'Payroll run deleted successfully',
    data: null,
  });
});

exports.finalizePayrollRun = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;
  const updatedBy = req.user.id;
  const userCtx = { roleName: req.user.role, companyId: req.user.company_id, branchId: req.user.branch_id };
  const finalizedPayrollRun = await payrollService.finalizePayrollRun(req.params.id, updatedBy, req, userCtx);
  
  res.status(200).json({
    success: true,
    message: 'Payroll run finalized successfully',
    data: finalizedPayrollRun,
  });
});

/**
 * POST /api/v1/payroll/runs/:id/process
 * Trigger the payroll processing engine for a draft payroll run.
 */
exports.processPayrollRun = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;

  const result = await payrollProcessingService.processPayrollRun(
    req.params.id,
    req.user.id,
    req
  );

  // Guard: zero employees processed
  if (result.zeroProcessed) {
    return next(
      new AppError(
        result.message || 'No employees could be processed.',
        422
      )
    );
  }

  const run = result.payrollRun;

  res.status(200).json({
    success: true,
    message: 'Payroll processed successfully',
    data: {
      payrollRun: {
        id:               run.id,
        payMonth:         run.pay_month,
        payYear:          run.pay_year,
        status:           run.status,
        periodStart:      run.period_start,
        periodEnd:        run.period_end,
        totalEmployees:   run.total_employees,
        totalGross:       run.total_gross,
        totalDeductions:  run.total_deductions,
        totalNet:         run.total_net,
        processedAt:      run.processed_at,
      },
      processedEmployees: result.processedCount,
      skippedEmployees:   result.skippedEmployees,
    },
  });
});

/**
 * GET /api/v1/payroll/runs/:id/payslips
 * Return all payslips for a payroll run, with run summary.
 */
exports.getRunPayslips = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;

  const userCtx = { 
    roleName: req.user?.role, 
    companyId: req.user?.company_id, 
    branchId: req.user?.branch_id 
  };
  const query = { ...req.query, payrollRunId: req.params.id };
  const result = await payrollPayslipService.getAllPayslips(query, userCtx);

  res.status(200).json({
    success: true,
    message: 'Payroll run payslips retrieved successfully',
    data: result,
  });
});

/**
 * GET /api/v1/payroll/payslips/:id
 * Return full detail for a single payslip.
 */
exports.getPayslipById = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;

  const userCtx = {
    roleName: req.user.role,
    role: req.user.role,
    companyId: req.user.company_id,
    company_id: req.user.company_id,
    branchId: req.user.branch_id,
    branch_id: req.user.branch_id,
  };

  if (req.user.role === 'EMPLOYEE') {
    const db = require('../../config/database');
    const { rows } = await db.query(
      `SELECT 1 FROM payslips p JOIN employees e ON p.employee_id = e.id WHERE p.id = $1 AND e.user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) {
      return next(new AppError('Forbidden: You can only view your own payslips', 403));
    }
  }

  const payslip = await payrollPayslipService.getPayslipById(req.params.id, userCtx);

  res.status(200).json({
    success: true,
    message: 'Payslip retrieved successfully',
    data: payslip,
  });
});

/**
 * GET /api/v1/payroll/payslips/:id/pdf
 * Stream a professional A4 payslip PDF for download.
 */
exports.downloadPayslipPDF = catchAsync(async (req, res, next) => {
  if (checkValidation(req, next)) return;

  const userCtx = {
    roleName: req.user.role,
    role: req.user.role,
    companyId: req.user.company_id,
    company_id: req.user.company_id,
    branchId: req.user.branch_id,
    branch_id: req.user.branch_id,
  };

  if (req.user.role === 'EMPLOYEE') {
    const db = require('../../config/database');
    const { rows } = await db.query(
      `SELECT 1 FROM payslips p JOIN employees e ON p.employee_id = e.id WHERE p.id = $1 AND e.user_id = $2`,
      [req.params.id, req.user.id]
    );
    if (rows.length === 0) {
      return next(new AppError('Forbidden: You can only download your own payslips', 403));
    }
  }

  // Fetch full payslip data from existing retrieval service (no recalculation)
  const payslipData = await payrollPayslipService.getPayslipById(req.params.id, userCtx);

  // Build a safe filename
  const code     = (payslipData.employee?.employeeCode || 'EMP').replace(/[^a-zA-Z0-9_-]/g, '-');
  const month    = String(payslipData.period?.payMonth || '').padStart(2, '0');
  const year     = String(payslipData.period?.payYear || '');
  const filename = `payslip-${code}-${month}-${year}.pdf`;

  // Set response headers before piping
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);

  // Generate and stream PDF
  try {
    generatePayslipPDF(payslipData, res);
  } catch (error) {
    console.error('PDF Generation Error:', error);
    if (!res.headersSent) {
      next(new AppError('PDF generation failed', 500));
    } else {
      res.end();
    }
  }
});

exports.sharePayslip = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const db = require('../../config/database');
  const { isSuperAdmin } = require('../../utils/roleUtils');

  const values = [req.user.id, id];
  let companyClause = '';
  if (!isSuperAdmin(req.user.role) && req.user.company_id) {
    values.push(req.user.company_id);
    companyClause = ` AND company_id = $${values.length}`;
  }

  const { rows } = await db.query(
    `UPDATE payslips SET is_shared = true, shared_at = NOW(), updated_by = $1, updated_at = NOW()
     WHERE id = $2 AND deleted_at IS NULL${companyClause} RETURNING id, is_shared, shared_at`,
    values
  );

  if (rows.length === 0) {
    return next(new AppError('Payslip not found', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Payslip sent to employee successfully',
    data: rows[0]
  });
});

exports.unsharePayslip = catchAsync(async (req, res, next) => {
  const { id } = req.params;
  const db = require('../../config/database');
  const { isSuperAdmin } = require('../../utils/roleUtils');

  const values = [req.user.id, id];
  let companyClause = '';
  if (!isSuperAdmin(req.user.role) && req.user.company_id) {
    values.push(req.user.company_id);
    companyClause = ` AND company_id = $${values.length}`;
  }

  const { rows } = await db.query(
    `UPDATE payslips SET is_shared = false, shared_at = NULL, updated_by = $1, updated_at = NOW()
     WHERE id = $2 AND deleted_at IS NULL${companyClause} RETURNING id, is_shared`,
    values
  );

  if (rows.length === 0) {
    return next(new AppError('Payslip not found', 404));
  }

  res.status(200).json({
    success: true,
    message: 'Payslip hidden from employee',
    data: rows[0]
  });
});

