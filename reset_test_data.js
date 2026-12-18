const { Client } = require('D:/siddhivinayak-groups/backend/node_modules/pg');

(async () => {
  const c = new Client({ host: 'localhost', port: 5432, user: 'postgres', password: '1234', database: 'siddhivinayak_db' });
  await c.connect();

  const tablesToTruncate = [
    'employee_tracking_pings',
    'employee_route_exits',
    'employee_route_shortcuts',
    'employee_tracking_sessions',
    'employee_work_routes',
    'employee_tracker_otps',
    'employee_tracker_credentials',
    'payslips',
    'payroll_runs',
    'leave_requests',
    'attendance',
    'salary_structures',
    'biometric_import_sessions',
    'employees',
  ];

  for (const t of tablesToTruncate) {
    try {
      await c.query(`TRUNCATE TABLE ${t} RESTART IDENTITY CASCADE`);
      console.log(`Cleared ${t}`);
    } catch (e) {
      if (e.code !== '42P01') console.warn(`Skipped ${t}:`, e.message);
    }
  }

  // Soft-delete Employee and Branch Admin users, keep Super Admin & Company Admin
  const delRes = await c.query(`
    UPDATE users SET deleted_at = NOW(), is_active = false
    WHERE deleted_at IS NULL
      AND role_id IN (SELECT id FROM roles WHERE UPPER(name) IN ('EMPLOYEE', 'BRANCH_ADMIN', 'TRACKER_ADMIN'))
  `);
  console.log(`Removed ${delRes.rowCount} old Employee / Branch Admin users`);

  await c.end();
  console.log('Done! Ready for clean testing.');
})().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
