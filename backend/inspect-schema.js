require('dotenv').config();
const { Pool } = require('pg');
const p = new Pool({
  host: process.env.DB_HOST, port: process.env.DB_PORT,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

async function run() {
  // 1. payslips exact columns in DB
  const ps = await p.query(
    "SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_name='payslips' ORDER BY ordinal_position"
  );
  console.log('\n=== payslips columns ===');
  ps.rows.forEach(r => console.log(`  ${r.column_name} | ${r.data_type} | nullable:${r.is_nullable} | default:${r.column_default}`));

  // 2. payroll_runs exact columns in DB
  const pr = await p.query(
    "SELECT column_name, data_type, is_nullable, column_default FROM information_schema.columns WHERE table_name='payroll_runs' ORDER BY ordinal_position"
  );
  console.log('\n=== payroll_runs columns ===');
  pr.rows.forEach(r => console.log(`  ${r.column_name} | ${r.data_type} | nullable:${r.is_nullable} | default:${r.column_default}`));

  // 3. employees exact columns in DB (just names)
  const emp = await p.query(
    "SELECT column_name, data_type FROM information_schema.columns WHERE table_name='employees' ORDER BY ordinal_position"
  );
  console.log('\n=== employees columns ===');
  emp.rows.forEach(r => console.log(`  ${r.column_name} | ${r.data_type}`));

  // 4. leave_types columns (check is_paid)
  const lt = await p.query(
    "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name='leave_types' ORDER BY ordinal_position"
  );
  console.log('\n=== leave_types columns ===');
  lt.rows.forEach(r => console.log(`  ${r.column_name} | ${r.data_type} | nullable:${r.is_nullable}`));

  // 5. attendance columns
  const att = await p.query(
    "SELECT column_name, data_type FROM information_schema.columns WHERE table_name='attendance' ORDER BY ordinal_position"
  );
  console.log('\n=== attendance columns ===');
  att.rows.forEach(r => console.log(`  ${r.column_name} | ${r.data_type}`));

  // 6. salary_type enum values
  const enums = await p.query(
    "SELECT t.typname, e.enumlabel FROM pg_type t JOIN pg_enum e ON t.oid = e.enumtypid WHERE t.typname IN ('salary_type','payroll_run_status','payslip_status','attendance_status') ORDER BY t.typname, e.enumsortorder"
  );
  console.log('\n=== enum values ===');
  enums.rows.forEach(r => console.log(`  ${r.typname}: ${r.enumlabel}`));

  // 7. Sample live data
  const empSample = await p.query(
    "SELECT id, employee_code, first_name, last_name, status, salary_type, base_salary, exit_date, hire_date, joining_date FROM employees WHERE deleted_at IS NULL AND status='active' LIMIT 3"
  );
  console.log('\n=== active employees sample ===');
  empSample.rows.forEach(r => console.log(JSON.stringify(r)));

  // 8. any attendance data
  const attSample = await p.query(
    "SELECT employee_id, date, status FROM attendance WHERE deleted_at IS NULL ORDER BY date DESC LIMIT 10"
  );
  console.log('\n=== attendance sample ===');
  attSample.rows.forEach(r => console.log(JSON.stringify(r)));

  // 9. any leave data with is_paid
  const leaveSample = await p.query(
    "SELECT lr.employee_id, lr.from_date, lr.to_date, lr.total_days, lr.status, lt.leave_code, lt.is_paid FROM leave_requests lr JOIN leave_types lt ON lr.leave_type_id=lt.id WHERE lr.deleted_at IS NULL LIMIT 5"
  );
  console.log('\n=== leave requests sample ===');
  leaveSample.rows.forEach(r => console.log(JSON.stringify(r)));

  // 10. existing payroll runs
  const runs = await p.query(
    "SELECT id, pay_month, pay_year, status, total_employees, period_start, period_end FROM payroll_runs WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT 5"
  );
  console.log('\n=== payroll_runs ===');
  runs.rows.forEach(r => console.log(JSON.stringify(r)));

  // 11. any payslips
  const slips = await p.query("SELECT COUNT(*) as cnt FROM payslips WHERE deleted_at IS NULL");
  console.log('\n=== payslips count ===', slips.rows[0].cnt);

  await p.end();
}

run().catch(e => { console.error(e.message); p.end(); });
