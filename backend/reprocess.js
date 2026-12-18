const db = require('./src/config/database');
const ps = require('./src/modules/payroll/payroll.processing.service');

async function run() {
  const runId = '971533a7-b460-44ad-a1cb-12331092d7ec';
  
  await db.query('DELETE FROM payslips WHERE payroll_run_id = $1', [runId]);
  await db.query(`UPDATE payroll_runs SET status = 'draft' WHERE id = $1`, [runId]);
  
  await ps.processPayrollRun(runId, '07df791c-1945-4d01-844b-078d1f1c9e00');
  console.log('Done processing');
}

run().catch(console.error).finally(()=>process.exit());
