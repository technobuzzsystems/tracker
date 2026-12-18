const db = require('./src/config/database');

db.query(
  "UPDATE employees SET deleted_at = NULL WHERE status = 'active' AND deleted_at IS NOT NULL RETURNING employee_code, first_name, last_name"
)
.then(r => {
  console.log('Fixed', r.rowCount, 'employees:');
  r.rows.forEach(e => console.log(' ', e.employee_code, '-', e.first_name, e.last_name));
  return db.query("SELECT employee_code, status, deleted_at FROM employees ORDER BY employee_code");
})
.then(r => {
  console.log('\nVerification - all employees now:');
  r.rows.forEach(e => console.log(' ', e.employee_code, '| status:', e.status, '| deleted_at:', e.deleted_at));
  process.exit(0);
})
.catch(e => { console.error(e.message); process.exit(1); });
