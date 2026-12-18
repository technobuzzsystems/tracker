const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function runMigration() {
  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '1234',
    database: process.env.DB_NAME || 'payroll_db'
  });

  try {
    await client.connect();
    console.log('Connected to database.');
    
    const filename = '030_create_dms_tables.sql';
    console.log(`Running ${filename}...`);
    const sqlPath = path.join(__dirname, 'src/database/migrations', filename);
    const sql = fs.readFileSync(sqlPath, 'utf8');
    await client.query(sql);
    console.log(`Migration ${filename} completed.`);
    
  } catch (err) {
    console.error('Error running migration:', err.message);
  } finally {
    await client.end();
    console.log('Disconnected from database.');
  }
}

runMigration();
