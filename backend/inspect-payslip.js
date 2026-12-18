require('dotenv').config();
const { Pool } = require('pg');
const p = new Pool({
  host: process.env.DB_HOST, port: process.env.DB_PORT,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

async function run() {
  // 1. company_settings full content
  const cs = await p.query("SELECT setting_key, setting_value FROM company_settings WHERE deleted_at IS NULL");
  console.log('\n=== company_settings ===');
  cs.rows.forEach(r => console.log(`  ${r.setting_key}:`, JSON.stringify(r.setting_value)));

  // 2. departments schema
  const dept = await p.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name='departments' ORDER BY ordinal_position");
  console.log('\n=== departments columns ===');
  dept.rows.forEach(r => console.log(`  ${r.column_name} | ${r.data_type}`));

  // 3. designations schema
  const des = await p.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name='designations' ORDER BY ordinal_position");
  console.log('\n=== designations columns ===');
  des.rows.forEach(r => console.log(`  ${r.column_name} | ${r.data_type}`));

  // 4. existing payslip with earnings_snapshot
  const ps = await p.query("SELECT id, payroll_run_id, employee_id, salary_type_snapshot, base_salary_snapshot, working_days, present_days, paid_leave_days, unpaid_leave_days, lop_days, gross_salary, lop_deduction, total_deductions, net_salary, earnings_snapshot, status, generated_at, created_at FROM payslips WHERE deleted_at IS NULL LIMIT 3");
  console.log('\n=== payslips ===');
  ps.rows.forEach(r => console.log(JSON.stringify(r, null, 2)));

  // 5. existing draft runs (for empty list test)
  const draft = await p.query("SELECT id, pay_month, pay_year, status FROM payroll_runs WHERE deleted_at IS NULL AND status='draft' LIMIT 3");
  console.log('\n=== draft runs ===');
  draft.rows.forEach(r => console.log(JSON.stringify(r)));

  // 6. processed runs
  const proc = await p.query("SELECT id, pay_month, pay_year, status, total_employees, total_gross, total_net FROM payroll_runs WHERE deleted_at IS NULL AND status='processed' LIMIT 3");
  console.log('\n=== processed runs ===');
  proc.rows.forEach(r => console.log(JSON.stringify(r)));

  // 7. sample department + designation data
  const deptData = await p.query("SELECT id, name FROM departments WHERE deleted_at IS NULL LIMIT 3");
  console.log('\n=== departments ===');
  deptData.rows.forEach(r => console.log(JSON.stringify(r)));

  const desData = await p.query("SELECT id, title FROM designations WHERE deleted_at IS NULL LIMIT 3");
  console.log('\n=== designations ===');
  desData.rows.forEach(r => console.log(JSON.stringify(r)));

  await p.end();
}
run().catch(e => { console.error(e.message); p.end(); });
