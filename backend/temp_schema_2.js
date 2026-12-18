const db = require('./src/config/database');
async function run() {
  try {
    const res = await db.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'leave_approval_history';
    `);
    console.log("leave_approval_history columns:", res.rows);
    const enumRes = await db.query(`
      SELECT unnest(enum_range(NULL::leave_status));
    `);
    console.log("leave_status enum:", enumRes.rows);
  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}
run();
