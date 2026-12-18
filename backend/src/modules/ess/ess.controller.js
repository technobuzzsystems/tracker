const annualSalaryPdfGen    = require('../payroll/annual.salary.pdf.generator');
const pfStatementPdfGen     = require('../payroll/pf.statement.pdf.generator');
const loanStatementPdfGen   = require('../payroll/loan.statement.pdf.generator');
const reimbursementPdfGen   = require('../payroll/reimbursement.statement.pdf.generator');
const tdsSummaryPdfGen      = require('../payroll/tds.summary.pdf.generator');
const ptStatementPdfGen     = require('../payroll/pt.statement.pdf.generator');
const esicStatementPdfGen   = require('../payroll/esic.statement.pdf.generator');
const uanDetailsPdfGen      = require('../payroll/uan.details.pdf.generator');
const pfNomineePdfGen       = require('../payroll/pf.nominee.pdf.generator');
const esicCardPdfGen        = require('../payroll/esic.card.pdf.generator');
const catchAsync = require('../../utils/catchAsync');

exports.downloadDocument = catchAsync(async (req, res, next) => {
  const { employee_id } = req.user;
  const { type } = req.params;
  const { year } = req.query;

  const nonYearDocs = ['payslip', 'uan-details', 'pf-nominee', 'esic-card'];
  if (!year && !nonYearDocs.includes(type)) {
    return res.status(400).json({ success: false, message: 'Year is required' });
  }
  if (!employee_id) {
    return res.status(400).json({ success: false, message: 'Employee profile not linked' });
  }

  let pdfBuffer;

  if (type === 'annual-salary') {
    pdfBuffer = await annualSalaryPdfGen.generate(employee_id, year);
  } else if (type === 'pf-statement') {
    pdfBuffer = await pfStatementPdfGen.generate(employee_id, year);
  } else if (type === 'loan-statement') {
    pdfBuffer = await loanStatementPdfGen.generate(employee_id, year);
  } else if (type === 'reimbursement') {
    pdfBuffer = await reimbursementPdfGen.generate(employee_id, year);
  } else if (type === 'tds-summary') {
    pdfBuffer = await tdsSummaryPdfGen.generate(employee_id, year);
  } else if (type === 'pt-statement') {
    pdfBuffer = await ptStatementPdfGen.generate(employee_id, year);
  } else if (type === 'esic-statement') {
    pdfBuffer = await esicStatementPdfGen.generate(employee_id, year);
  } else if (type === 'pf-annual-statement') {
    // PF Annual is same data as PF Statement (Financial Year span)
    pdfBuffer = await pfStatementPdfGen.generate(employee_id, year);
  } else if (type === 'uan-details') {
    pdfBuffer = await uanDetailsPdfGen.generate(employee_id);
  } else if (type === 'pf-nominee') {
    pdfBuffer = await pfNomineePdfGen.generate(employee_id);
  } else if (type === 'esic-card') {
    pdfBuffer = await esicCardPdfGen.generate(employee_id);
  } else if (type === 'payslip') {
    const { rows } = await require('../../config/database').query(
      `SELECT p.id FROM payslips p
       JOIN payroll_runs pr ON p.payroll_run_id = pr.id
       WHERE p.employee_id = $1 AND p.deleted_at IS NULL AND (p.is_shared = true OR pr.status = 'finalized')
       ORDER BY pr.pay_year DESC, pr.pay_month DESC LIMIT 1`,
      [employee_id]
    );
    if (rows.length === 0) return res.status(404).json({ success: false, message: 'No payslip found' });
    const payslipData = await require('../payroll/payroll.payslip.service').getPayslipById(rows[0].id, req.user);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="payslip.pdf"`);
    return require('../payroll/payslip.pdf.generator').generatePayslipPDF(payslipData, res);
  } else {
    return res.status(400).json({ success: false, message: 'Invalid document type' });
  }

  if (type !== 'payslip') {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${type}-${year}.pdf"`);
    res.send(pdfBuffer);
  }
});
