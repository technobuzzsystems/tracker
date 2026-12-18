const db = require('./src/config/database');

async function checkPayslipsSchema() {
  try {
    const res = await db.query(
      "SELECT column_name FROM information_schema.columns WHERE table_name = 'payslips'"
    );
    console.log('payslips columns:', res.rows.map(r => r.column_name));
  } catch (err) {
    console.error(err);
  } finally {
    process.exit();
  }
}

checkPayslipsSchema();
