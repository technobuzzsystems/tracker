const fs = require('fs');
const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

const TARGET_TABLES = [
  'biometric_import_rows',
  'biometric_punch_logs',
  'biometric_import_sessions',
  'attendance_import_rows',
  'attendance_import_sessions',
  'attendance',
  'payslips',
  'payroll_runs'
];

const MASTER_TABLES = [
  'employees',
  'departments',
  'designations',
  'salary_structures',
  'attendance_policy_settings',
  'leave_requests',
  'leave_types',
  'holidays',
  'company_settings'
];

async function runCleanup() {
  const client = await pool.connect();
  console.log("Starting Attendance Transactional Data Cleanup...\n");

  try {
    // 1. BACKUP DATA
    console.log("--- 1. CREATING BACKUP ---");
    const backupData = {};
    for (const table of TARGET_TABLES) {
      const res = await client.query(`SELECT * FROM ${table}`);
      backupData[table] = res.rows;
      console.log(`Backed up ${res.rows.length} rows from ${table}`);
    }
    const backupPath = './attendance_payroll_backup.json';
    fs.writeFileSync(backupPath, JSON.stringify(backupData, null, 2));
    console.log(`Backup successfully saved to ${backupPath}\n`);

    // 2. GET INITIAL COUNTS
    console.log("--- 2. INITIAL RECORD COUNTS ---");
    const initialCounts = {};
    for (const table of [...TARGET_TABLES, ...MASTER_TABLES]) {
      const res = await client.query(`SELECT COUNT(*) as count FROM ${table}`);
      initialCounts[table] = res.rows[0].count;
      console.log(`${table}: ${res.rows[0].count}`);
    }
    console.log("\n");

    // 3. EXECUTE CLEANUP IN TRANSACTION
    console.log("--- 3. EXECUTING CLEANUP TRANSACTION ---");
    await client.query('BEGIN');
    
    // We use explicit DELETE statements in dependency order as per user request
    const deletedCounts = {};
    for (const table of TARGET_TABLES) {
      const res = await client.query(`DELETE FROM ${table}`);
      deletedCounts[table] = res.rowCount;
      console.log(`Deleted ${res.rowCount} rows from ${table}`);
    }

    await client.query('COMMIT');
    console.log("TRANSACTION COMMITTED SUCCESSFULLY.\n");

    // 4. GET FINAL COUNTS
    console.log("--- 4. FINAL VERIFICATION ---");
    console.log("Deleted Transactional Tables (Should be 0):");
    for (const table of TARGET_TABLES) {
      const res = await client.query(`SELECT COUNT(*) as count FROM ${table}`);
      console.log(`${table}: ${res.rows[0].count} (Deleted: ${deletedCounts[table]})`);
    }

    console.log("\nPreserved Master Tables (Should match initial):");
    let masterSafe = true;
    for (const table of MASTER_TABLES) {
      const res = await client.query(`SELECT COUNT(*) as count FROM ${table}`);
      console.log(`${table}: ${res.rows[0].count} (Initial: ${initialCounts[table]})`);
      if (res.rows[0].count !== initialCounts[table]) {
        masterSafe = false;
      }
    }

    console.log("\n--- CLEANUP REPORT ---");
    if (masterSafe) {
      console.log("SUCCESS: All master tables safely preserved.");
      console.log("SUCCESS: Transactional data fully cleaned.");
      console.log("APPLICATION STATUS: Ready for fresh attendance uploads, payroll processing, and payslip generation.");
    } else {
      console.error("WARNING: Master data mismatch detected. Please review logs.");
    }

  } catch (err) {
    console.error("ERROR OCCURRED. ROLLING BACK TRANSACTION...", err.message);
    await client.query('ROLLBACK');
    console.log("TRANSACTION ROLLED BACK. No data was deleted.");
  } finally {
    client.release();
    pool.end();
  }
}

runCleanup();
