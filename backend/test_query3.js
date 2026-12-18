const db = require('./src/config/database');

async function testQuery() {
  try {
    const res = await db.query('SELECT * FROM attendance WHERE deleted_at IS NULL');
    console.log("Attendance count (not deleted):", res.rows.length);
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}

testQuery();
