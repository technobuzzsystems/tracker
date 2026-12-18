const db = require('./src/config/database');
async function run() {
  try {
    const res = await db.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'leave_requests';
    `);
    console.log("leave_requests columns:", res.rows);
    const res2 = await db.query(`
      SELECT column_name, data_type 
      FROM information_schema.columns 
      WHERE table_name = 'leave_types';
    `);
    console.log("leave_types columns:", res2.rows);
  } catch (err) {
    console.error(err);
  } finally {
    process.exit(0);
  }
}
run();
