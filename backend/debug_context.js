const db = require('./src/config/database');
async function check() {
  const res = await db.query(`
    SELECT u.id, u.email, r.name as role, e.company_id, e.branch_id
    FROM users u
    JOIN roles r ON u.role_id = r.id
    LEFT JOIN employees e ON u.id = e.user_id
    WHERE u.email IN ('companyadmin@default.com', 'branchadmin@default.com', 'superadmin@payroll.com')
  `);
  console.log('Admin user contexts:');
  console.log(JSON.stringify(res.rows, null, 2));

  const c = await db.query('SELECT id, name FROM companies');
  console.log('\nCompanies:', JSON.stringify(c.rows));

  const b = await db.query('SELECT id, branch_name, company_id FROM branches WHERE deleted_at IS NULL');
  console.log('\nBranches:', JSON.stringify(b.rows));

  const shifts = await db.query('SELECT id, name, company_id, branch_id FROM shifts WHERE deleted_at IS NULL');
  console.log('\nShifts:', JSON.stringify(shifts.rows));

  process.exit(0);
}
check().catch(e => { console.error(e.message); process.exit(1); });
