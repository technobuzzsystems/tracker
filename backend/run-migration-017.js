/**
 * One-shot migration runner for 017_create_salary_structures_table.sql
 * Usage: node run-migration-017.js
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
  'src/database/migrations/017_create_salary_structures_table.sql'
);

(async () => {
  const client = await pool.connect();
  try {
    const sql = fs.readFileSync(migrationFile, 'utf8');
    console.log('Running migration 017...');
    await client.query(sql);
    console.log('✅ Migration 017 completed successfully.');
  } catch (err) {
    console.error('❌ Migration failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
})();
