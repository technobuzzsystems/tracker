const db = require('./src/config/database');

async function resetSeptemberRun() {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    
    // 1. Get the run ID for September 2026
    const { rows } = await client.query(
      `SELECT id FROM payroll_runs WHERE pay_month = 9 AND pay_year = 2026`
    );
    
    if (rows.length > 0) {
      const runId = rows[0].id;
      console.log("Found September 2026 Run ID:", runId);
      
      // 2. Delete payslips associated with this run
      const { rowCount: payslipsDeleted } = await client.query(
        `DELETE FROM payslips WHERE payroll_run_id = $1`,
        [runId]
      );
      console.log(`Deleted ${payslipsDeleted} payslips.`);
      
      // 3. Delete the payroll run itself
      const { rowCount: runDeleted } = await client.query(
        `DELETE FROM payroll_runs WHERE id = $1`,
        [runId]
      );
      console.log(`Deleted ${runDeleted} payroll run.`);
      
      await client.query('COMMIT');
      console.log("Successfully reset September 2026 payroll run.");
    } else {
      console.log("No September 2026 run found.");
    }
  } catch (err) {
    await client.query('ROLLBACK');
    console.error(err);
  } finally {
    client.release();
    process.exit(0);
  }
}

resetSeptemberRun();
