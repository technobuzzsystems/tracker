const db = require('./src/config/database');

async function checkPayrollDates() {
  try {
    const { rows } = await db.query('SELECT id, pay_month, pay_year, period_start, period_end FROM payroll_runs ORDER BY created_at DESC LIMIT 5');
    console.log('Payroll runs in database:');
    rows.forEach(row => {
      console.log(`ID: ${row.id}`);
      console.log(`  Month: ${row.pay_month}, Year: ${row.pay_year}`);
      console.log(`  Period Start: ${row.period_start} (type: ${typeof row.period_start})`);
      console.log(`  Period End: ${row.period_end} (type: ${typeof row.period_end})`);
      console.log();
    });
    process.exit(0);
  } catch (err) {
    console.error('Error:', err);
    process.exit(1);
  }
}

checkPayrollDates();
