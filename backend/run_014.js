const fs = require('fs');
const path = require('path');
const db = require('./src/config/database');

async function run() {
  try {
    const sql = fs.readFileSync(path.join(__dirname, 'src', 'database', 'migrations', '014_add_base_salary_to_employees.sql'), 'utf8');
    await db.query(sql);
    console.log('Migration 014 executed successfully');
    process.exit(0);
  } catch (err) {
    console.error('Error running migration 014:', err);
    process.exit(1);
  }
}
run();
