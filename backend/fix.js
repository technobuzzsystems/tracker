const db = require('./src/config/database');
async function fix() {
  try {
    const res = await db.query('SELECT id FROM users ORDER BY created_at ASC LIMIT 1');
    const adminId = res.rows[0].id;

    // update comp_off_credits
    await db.query(`UPDATE comp_off_credits SET expires_at = worked_date + interval '30 days'`);
    await db.query(`UPDATE comp_off_credits SET approved_by = $1 WHERE status = 'approved' AND approved_by IS NULL`, [adminId]);

    // update overtime_requests
    await db.query(`UPDATE overtime_requests SET approved_hours = 2 WHERE status = 'approved' AND (approved_hours = 0 OR approved_hours IS NULL)`);
    await db.query(`UPDATE overtime_requests SET approved_by = $1 WHERE status = 'approved' AND approved_by IS NULL`, [adminId]);

    console.log('Successfully updated existing records!');
  } catch (error) {
    console.error(error);
  } finally {
    process.exit(0);
  }
}
fix();
