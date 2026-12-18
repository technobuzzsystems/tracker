const db = require('./src/config/database');

async function checkPayslip() {
  try {
    const payslips = await db.query("SELECT * FROM payslips WHERE payroll_run_id = '82e0144a-4d10-4a45-b8cd-1010cd81bd59' LIMIT 1");
    console.log(payslips.rows[0]);
    console.log("Snapshot:", payslips.rows[0].earnings_snapshot);
  } catch (err) {
    console.error(err);
  } finally {
    process.exit();
  }
}
checkPayslip();
