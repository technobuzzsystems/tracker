/**
 * One-shot migration runner for 018_add_earnings_snapshot_to_payslips.sql
 */
require('dotenv').config();
const fs   = require('fs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     process.env.DB_PORT,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const migrationFile = path.join(
  __dirname,
  'src/database/migrations/018_add_earnings_snapshot_to_payslips.sql'
);

(async () => {
  const client = await pool.connect();
  try {
    const sql = fs.readFileSync(migrationFile, 'utf8');
    console.log('Running migration 018...');
    await client.query(sql);
    console.log('✅ Migration 018 completed successfully.');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
})();
