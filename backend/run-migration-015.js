const fs = require('fs');
const path = require('path');
const db = require('./src/config/database');

async function runMigration015() {
  try {
    console.log('Running migration: 015_create_payroll_tables.sql');
    const migrationFile = path.join(__dirname, 'src', 'database', 'migrations', '015_create_payroll_tables.sql');
    const sql = fs.readFileSync(migrationFile, 'utf8');
    await db.query(sql);
    console.log('Migration 015 executed successfully');
    process.exit(0);
  } catch (err) {
    console.error('Error running migration:', err);
    process.exit(1);
  }
}

runMigration015();
