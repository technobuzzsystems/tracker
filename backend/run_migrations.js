const { Client } = require('pg');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function runMigrations() {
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

    const runFile = async (filename) => {
      console.log(`Running ${filename}...`);
      const sqlPath = path.join(__dirname, 'src/database/migrations', filename);
      const sql = fs.readFileSync(sqlPath, 'utf8');
      await client.query(sql);
      console.log(`Migration ${filename} completed.`);
    };

    await runFile('023_create_companies_table.sql');
    await runFile('024_create_branches_table.sql');
    await runFile('025_alter_tables_add_tenant_ids.sql');
    await runFile('026_create_salary_components.sql');
    await runFile('037_add_leave_workflow.sql');

    const bcrypt = require('bcrypt');
    const hash = await bcrypt.hash('Admin@123', 12);
    try {
      await client.query('UPDATE users SET password_hash = $1', [hash]);
      console.log('Updated passwords (password_hash)');
    } catch(e) {
      try {
        await client.query('UPDATE users SET password = $1', [hash]);
        console.log('Updated passwords (password)');
      } catch(e2) {
        console.log('Could not update passwords:', e2.message);
      }
    }

  } catch (err) {
    console.error('Error running migrations:', err.message);
  } finally {
    await client.end();
    console.log('Disconnected from database.');
  }
}

runMigrations();
