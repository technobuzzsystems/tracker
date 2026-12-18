require('dotenv').config();
const { Pool } = require('pg');
const pool = new Pool();

async function run() {
  try {
    await pool.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS uan VARCHAR(50)`);
    console.log('Added uan column to employees table successfully');
  } catch (err) {
    console.error('Error adding uan column:', err);
  } finally {
    pool.end();
  }
}

run();
