const db = require('../src/config/database');

async function fixAll() {
  const fixes = [
    // employees
    `ALTER TABLE employees ALTER COLUMN company_id DROP DEFAULT`,
    `ALTER TABLE employees ALTER COLUMN company_id DROP NOT NULL`,
    `ALTER TABLE employees ALTER COLUMN branch_id DROP DEFAULT`,
    `ALTER TABLE employees ALTER COLUMN branch_id DROP NOT NULL`,
    // attendance
    `ALTER TABLE attendance ALTER COLUMN company_id DROP DEFAULT`,
    `ALTER TABLE attendance ALTER COLUMN branch_id DROP DEFAULT`,
    `ALTER TABLE attendance ALTER COLUMN branch_id DROP NOT NULL`,
  ];
  
  for (const sql of fixes) {
    try {
      await db.query(sql);
      console.log('OK:', sql);
    } catch (e) {
      console.log('SKIP (already ok):', sql, e.message);
    }
  }
  console.log('All done!');
}
fixAll().catch(console.error);
