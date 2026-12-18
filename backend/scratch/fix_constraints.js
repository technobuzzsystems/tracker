const db = require('../src/config/database');

async function fixConstraints() {
  console.log('Making branch_id nullable in departments...');
  await db.query(`ALTER TABLE departments ALTER COLUMN branch_id DROP NOT NULL`);
  await db.query(`ALTER TABLE departments ALTER COLUMN branch_id DROP DEFAULT`);
  await db.query(`ALTER TABLE departments ALTER COLUMN company_id DROP DEFAULT`);
  
  console.log('Making branch_id nullable in designations...');
  await db.query(`ALTER TABLE designations ALTER COLUMN branch_id DROP NOT NULL`);
  await db.query(`ALTER TABLE designations ALTER COLUMN branch_id DROP DEFAULT`);
  
  // Also check designations for company_id constraint
  const designCols = await db.query(`
    SELECT column_name, is_nullable, column_default 
    FROM information_schema.columns 
    WHERE table_name = 'designations' AND column_name IN ('company_id', 'branch_id')
  `);
  console.log('designations:', designCols.rows);
  
  console.log('Done!');
}
fixConstraints().catch(console.error);
