const db = require('./src/config/database');
async function migrate() {
  try {
    await db.query(`
      ALTER TABLE attendance_policy_settings 
      ADD COLUMN IF NOT EXISTS max_paid_leaves INTEGER DEFAULT 0,
      ADD COLUMN IF NOT EXISTS enable_pf BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS enable_esi BOOLEAN DEFAULT true,
      ADD COLUMN IF NOT EXISTS enable_pt BOOLEAN DEFAULT true;
    `);
    console.log("Migration successful");
  } catch (err) {
    console.error(err);
  } finally {
    process.exit();
  }
}
migrate();
