const db = require('./src/config/database'); 
const payrollService = require('./src/modules/payroll/payroll.service'); 
(async () => { 
  try { 
    const { rows: userRows } = await db.query('SELECT id, email FROM users LIMIT 1');
    const validUserId = userRows[0].id;
    const { rows } = await db.query("SELECT id FROM payroll_runs WHERE status = 'processed' ORDER BY created_at DESC LIMIT 1"); 
    if (rows.length === 0) return console.log('No processed runs'); 
    const id = rows[0].id; 
    console.log('Found run:', id, 'Using user:', validUserId); 
    await payrollService.finalizePayrollRun(id, validUserId, { user: { id: validUserId, email: userRows[0].email } }); 
    console.log('Success'); 
  } catch(e) { 
    console.error('ERROR:', e); 
  } finally { 
    process.exit(0); 
  } 
})();
