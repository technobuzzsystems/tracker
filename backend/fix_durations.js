const db = require('./src/config/database');
async function run() {
  try {
    await db.query("UPDATE loan_types SET max_duration = 12 WHERE name = 'Salary'");
    await db.query("UPDATE loan_types SET max_duration = 6 WHERE name = 'Company Advance'");
    await db.query("UPDATE loan_types SET max_duration = 120 WHERE name = 'Home'");
    await db.query("UPDATE loan_types SET max_duration = 36 WHERE name = 'Medical'");
    console.log('Fixed old durations');
    process.exit(0);
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
}
run();
