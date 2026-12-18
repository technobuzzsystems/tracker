const db = require('./src/config/database');
async function run() {
  try {
    await db.query('ALTER TABLE loan_types ADD COLUMN IF NOT EXISTS max_duration INT DEFAULT 24;');
    console.log('Column max_duration added to loan_types');
    process.exit(0);
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
}
run();
