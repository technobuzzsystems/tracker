const { Pool } = require('pg');
const pool = new Pool({ database: 'payroll_db', password: 'root', user: 'postgres', port: 5432 });
pool.query("SELECT t.*, e.first_name, e.last_name, e.employee_code FROM tax_declarations t JOIN employees e ON t.employee_id = e.id WHERE t.financial_year = '2026-2027'")
  .then(res => { console.log(JSON.stringify(res.rows, null, 2)); process.exit(0); })
  .catch(e => { console.error(e); process.exit(1); });
