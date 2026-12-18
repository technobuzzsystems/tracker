const db = require('./src/config/database');

async function testQuery() {
  try {
    const { rows } = await db.query(
      `SELECT id, pay_month, pay_year, status FROM payroll_runs WHERE pay_month = 9 AND pay_year = 2026`
    );
    console.log("Payroll Runs:", rows);
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}

testQuery();
