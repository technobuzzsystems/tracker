require('dotenv').config();
const { Pool } = require('pg');
const p = new Pool({
  host: process.env.DB_HOST, port: process.env.DB_PORT,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

async function run() {
  // 1. leave_types with is_paid
  const lt = await p.query(
    "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name='leave_types' ORDER BY ordinal_position"
  );
  console.log('\n=== leave_types columns ===');
  lt.rows.forEach(r => console.log(`  ${r.column_name} | ${r.data_type} | nullable:${r.is_nullable}`));

  // 2. employees - check exit_date
  const edt = await p.query(
    "SELECT column_name FROM information_schema.columns WHERE table_name='employees' AND column_name='exit_date'"
  );
  console.log('\n=== employees.exit_date exists:', edt.rows.length > 0);

  // 3. Sample active employees
  const empSample = await p.query(
    "SELECT id, employee_code, first_name, last_name, status, salary_type, base_salary FROM employees WHERE deleted_at IS NULL AND status='active' LIMIT 5"
  );
  console.log('\n=== active employees ===');
  empSample.rows.forEach(r => console.log(JSON.stringify(r)));

  // 4. attendance sample
  const attSample = await p.query(
    "SELECT employee_id, date, status FROM attendance WHERE deleted_at IS NULL ORDER BY date DESC LIMIT 10"
  );
  console.log('\n=== attendance ===');
  attSample.rows.forEach(r => console.log(JSON.stringify(r)));

  // 5. leave requests
  const leaves = await p.query(
    "SELECT lr.employee_id, lr.from_date, lr.to_date, lr.total_days, lr.status, lt.leave_code, lt.is_paid FROM leave_requests lr LEFT JOIN leave_types lt ON lr.leave_type_id=lt.id WHERE lr.deleted_at IS NULL LIMIT 5"
  );
  console.log('\n=== leave requests ===');
  leaves.rows.forEach(r => console.log(JSON.stringify(r)));

  // 6. payroll runs
  const runs = await p.query(
    "SELECT id, pay_month, pay_year, status, total_employees, period_start::text, period_end::text FROM payroll_runs WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 5"
  );
  console.log('\n=== payroll_runs ===');
  runs.rows.forEach(r => console.log(JSON.stringify(r)));

  // 7. salary_structures
  const ss = await p.query(
    "SELECT ss.employee_id, ss.basic, ss.hra, ss.allowances, e.employee_code FROM salary_structures ss JOIN employees e ON ss.employee_id=e.id LIMIT 5"
  );
  console.log('\n=== salary_structures ===');
  ss.rows.forEach(r => console.log(JSON.stringify(r)));

  await p.end();
}
run().catch(e => { console.error(e.message); p.end(); });
