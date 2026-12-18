const fs = require('fs');
const { Pool } = require('pg');
require('dotenv').config();

const { generatePayslipPDF } = require('./src/modules/payroll/payslip.pdf.generator');
const payrollProcessingService = require('./src/modules/payroll/payroll.processing.service');
const payrollPayslipService = require('./src/modules/payroll/payroll.payslip.service');
const AppError = require('./src/utils/AppError');

const pool = new Pool({
  host: process.env.DB_HOST, port: process.env.DB_PORT,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

function pass(msg) { console.log(`  ✅ PASS: ${msg}`); }
function fail(msg) { console.log(`  ❌ FAIL: ${msg}`); }
function check(cond, passMsg, failMsg) { cond ? pass(passMsg) : fail(failMsg); return cond; }

async function main() {
  console.log('\n=== TASK 4: Regression & Fixes - September 2026 ===\n');
  const adminId = (await pool.query("SELECT id FROM users WHERE email='admin@company.com' LIMIT 1")).rows[0].id;
  const e2eEmp = await pool.query(
    "SELECT ss.employee_id FROM salary_structures ss JOIN employees e ON ss.employee_id=e.id AND e.deleted_at IS NULL AND e.status='active' LIMIT 1"
  );
  const empId = e2eEmp.rows[0].employee_id;

  // Clean up any existing September attendance to ensure exact math
  await pool.query("DELETE FROM attendance WHERE employee_id=$1 AND date >= '2026-09-01' AND date <= '2026-09-30'", [empId]);

  // Insert exactly 29 present days (September has 30 days, we'll leave 1 day absent to trigger 1 LOP day)
  console.log('Inserting attendance for September 2026...');
  let dates = [];
  for (let i = 1; i <= 29; i++) {
    dates.push(`2026-09-${String(i).padStart(2, '0')}`);
  }
  
  for (const d of dates) {
    try {
      await pool.query(
        "INSERT INTO attendance(employee_id,date,status,created_by,updated_by) VALUES($1,$2,'present',$3,$3) ON CONFLICT DO NOTHING",
        [empId, d, adminId]
      );
    } catch (_) {}
  }
  
  try {
    await pool.query(
      "INSERT INTO attendance(employee_id,date,status,created_by,updated_by) VALUES($1,$2,'absent',$3,$3) ON CONFLICT DO NOTHING",
      [empId, '2026-09-30', adminId]
    );
  } catch (_) {}

  const payrollService = require('./src/modules/payroll/payroll.service');
  console.log('Creating Draft Run for Sept 2026...');
  await pool.query("UPDATE payroll_runs SET deleted_at=CURRENT_TIMESTAMP WHERE pay_month=9 AND pay_year=2026 AND deleted_at IS NULL");
  const runRow = await payrollService.createPayrollRun({ payMonth: 9, payYear: 2026 }, adminId);
  const runId = runRow.id;

  // Process Run
  console.log('Processing Run...');
  const result = await payrollProcessingService.processPayrollRun(runId);
  console.log(`Processed: ${result.processedEmployees} employees`);

  // Fetch Payslip
  console.log('Fetching Payslip...');
  const psRow = await pool.query("SELECT id FROM payslips WHERE payroll_run_id=$1 LIMIT 1", [runId]);
  const payslipId = psRow.rows[0].id;
  const payslipData = await payrollPayslipService.getPayslipById(payslipId);

  // Assertions (September Math)
  // Working days = 30. Payable Days = 29. LOP Days = 1.
  // Basic = 18000. Earned = 18000 / 30 * 29 = 17400.
  // HRA = 9000. Earned = 9000 / 30 * 29 = 8700.
  // Allowances = 5000. Earned = 5000 / 30 * 29 = 4833.33.
  // Gross = 30933.33.
  // PF = 12% of 17400 = 2088 -> Capped at 1800!
  // ESI = 0. (Gross > 21000)
  // PT = 200 (Not Feb).
  // Total Deductions = 1800 + 200 = 2000.
  // Net = 30933.33 - 2000 = 28933.33.

  const slip = payslipData;
  console.log('\n--- Checking Math ---');
  check(slip.attendance.payableDays === 29, 'Payable Days = 29', `Got ${slip.attendance.payableDays}`);
  check(slip.attendance.lopDays === 1, 'LOP Days = 1', `Got ${slip.attendance.lopDays}`);
  check(parseFloat(slip.earnings.earnedBasic) === 17400.00, 'Earned Basic = 17400.00', `Got ${slip.earnings.earnedBasic}`);
  check(parseFloat(slip.earnings.earnedHra) === 8700.00, 'Earned HRA = 8700.00', `Got ${slip.earnings.earnedHra}`);
  check(Math.abs(parseFloat(slip.earnings.earnedAllowances) - 4833.33) < 0.01, 'Earned Allowances = 4833.33', `Got ${slip.earnings.earnedAllowances}`);
  check(Math.abs(parseFloat(slip.earnings.grossSalary) - 30933.33) < 0.01, 'Gross Salary = 30933.33', `Got ${slip.earnings.grossSalary}`);
  check(parseFloat(slip.deductions.pf) === 1800.00, 'PF = 1800.00', `Got ${slip.deductions.pf}`);
  check(parseFloat(slip.deductions.professionalTax) === 200.00, 'PT = 200.00', `Got ${slip.deductions.professionalTax}`);
  check(parseFloat(slip.deductions.totalDeductions) === 2000.00, 'Total Deductions = 2000.00', `Got ${slip.deductions.totalDeductions}`);
  check(Math.abs(parseFloat(slip.netSalary) - 28933.33) < 0.01, 'Net Pay = 28933.33', `Got ${slip.netSalary}`);
  
  // Create PDF
  console.log('\n--- Generating PDF ---');
  const pdfPath = 'payslip-sep-2026.pdf';
  const writeStream = fs.createWriteStream(pdfPath);
  generatePayslipPDF(payslipData, writeStream);
  
  await new Promise((resolve, reject) => {
    writeStream.on('finish', resolve);
    writeStream.on('error', reject);
  });
  
  const pdfBuffer = fs.readFileSync(pdfPath);
  console.log('--- Checking PDF Output ---');
  check(pdfBuffer.slice(0,4).toString('ascii') === '%PDF', 'PDF opens successfully', 'Invalid signature');
  check(pdfBuffer.length > 2000, 'PDF size is valid', 'PDF too small');
  
  console.log('\nAll tests complete.');
  await pool.end();
}

main().catch(async (e) => {
  console.error('\n💥 Uncaught error:', e.message, e.stack);
  await pool.end();
});
