const db = require('./src/config/database');
async function run() {
  try {
    // Check if ot_status column exists in attendance
    const r1 = await db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'attendance' AND column_name IN ('ot_status', 'ot_approved_hours', 'ot_approved_by', 'ot_approved_at')");
    console.log('attendance OT cols:', r1.rows.map(c=>c.column_name));

    // Check comp_off_credits columns
    const r2 = await db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'comp_off_credits'");
    console.log('comp_off_credits cols:', r2.rows.map(c=>c.column_name));

    // Check overtime_requests columns
    const r3 = await db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'overtime_requests'");
    console.log('overtime_requests cols:', r3.rows.map(c=>c.column_name));

    // Check if CO leave_type exists
    const r4 = await db.query("SELECT * FROM leave_types WHERE leave_code = 'CO'");
    console.log('CO leave type:', r4.rows);

    // Check reports route - which URL does angular call?
    // Check attendance_policy_settings columns
    const r5 = await db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'attendance_policy_settings'");
    console.log('attendance_policy_settings cols:', r5.rows.map(c=>c.column_name));

    process.exit(0);
  } catch(e) {
    console.error('Error:', e.message);
    process.exit(1);
  }
}
run();
