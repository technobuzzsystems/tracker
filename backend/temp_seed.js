const db = require('./src/config/database');
(async () => {
  await db.query("INSERT INTO departments (department_code, name, description) VALUES ('HR', 'HR', 'Human Resources') ON CONFLICT DO NOTHING");
  const deptRes = await db.query("SELECT id FROM departments WHERE department_code = 'HR'");
  const deptId = deptRes.rows[0].id;
  await db.query("INSERT INTO designations (department_id, designation_code, title, level) VALUES ($1, 'MGR', 'Manager', 3) ON CONFLICT DO NOTHING", [deptId]);
  console.log('Seeded');
  process.exit(0);
})();
