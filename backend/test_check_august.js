const db = require('./src/config/database');

async function checkAugustPayslip() {
  try {
    const payslipId = '85f3e1fe-38fd-4b9f-b989-eb82151d6fed';
    const res = await db.query(
      `SELECT p.*, e.first_name, e.last_name
       FROM payslips p
       JOIN employees e ON p.employee_id = e.id
       WHERE p.id = $1`,
      [payslipId]
    );
    console.log('August Payslip Row in DB:', res.rows[0]);

    // Check attendance records for August 2026 for this employee
    const empId = res.rows[0].employee_id;
    const attRes = await db.query(
      `SELECT status, COUNT(*)::int
       FROM attendance
       WHERE employee_id = $1 AND date >= '2026-08-01' AND date <= '2026-08-31' AND deleted_at IS NULL
       GROUP BY status`,
      [empId]
    );
    console.log('August Attendance Grouped:', attRes.rows);

  } catch (err) {
    console.error(err);
  } finally {
    process.exit();
  }
}

checkAugustPayslip();
