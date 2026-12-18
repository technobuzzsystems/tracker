const db = require('./src/config/database');

async function testQuery() {
  try {
    const res = await db.query('SELECT * FROM attendance');
    console.log("Attendance count:", res.rows.length);
    if(res.rows.length > 0) console.log("Sample:", res.rows[0]);
    
    const empRes = await db.query('SELECT id, employee_code FROM employees');
    console.log("Employees count:", empRes.rows.length);
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}

testQuery();
