require('dotenv').config();
const { Pool } = require('pg');
const p = new Pool({
  host: process.env.DB_HOST, port: process.env.DB_PORT,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

async function run() {
  // all tables
  const tbls = await p.query(
    "SELECT table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY table_name"
  );
  console.log('All tables:', tbls.rows.map(x => x.table_name).join(', '));

  // leave_types
  const lt = await p.query(
    "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_name='leave_types' ORDER BY ordinal_position"
  );
  console.log('\n=== leave_types columns ===');
  lt.rows.forEach(r => console.log(`  ${r.column_name} | ${r.data_type} | nullable:${r.is_nullable}`));

  // any leaves
  try {
    const lr = await p.query("SELECT id, employee_id, from_date, to_date, status FROM leaves LIMIT 3");
    console.log('\n=== leaves ===');
    lr.rows.forEach(r => console.log(JSON.stringify(r)));
  } catch(e) { console.log('no leaves table:', e.message); }

  // payroll_runs draft ones
  const runs = await p.query(
    "SELECT id, pay_month, pay_year, status, period_start::text, period_end::text FROM payroll_runs WHERE deleted_at IS NULL AND status='draft' LIMIT 3"
  );
  console.log('\n=== draft payroll_runs ===');
  runs.rows.forEach(r => console.log(JSON.stringify(r)));

  // salary_structures with employee info
  const ss = await p.query(
    "SELECT ss.employee_id, ss.basic, ss.hra, ss.allowances, e.employee_code, e.salary_type FROM salary_structures ss JOIN employees e ON ss.employee_id=e.id LIMIT 5"
  );
  console.log('\n=== salary_structures ===');
  ss.rows.forEach(r => console.log(JSON.stringify(r)));

  await p.end();
}
run().catch(e => { console.error(e.message); p.end(); });
