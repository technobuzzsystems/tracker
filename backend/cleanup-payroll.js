const db = require('./src/config/database');

async function cleanupPayroll() {
  try {
    console.log('Cleaning up payroll_runs table...');
    await db.query('DELETE FROM payroll_runs');
    console.log('Payroll runs cleaned up successfully');
    process.exit(0);
  } catch (err) {
    console.error('Error cleaning up:', err);
    process.exit(1);
  }
}

cleanupPayroll();
