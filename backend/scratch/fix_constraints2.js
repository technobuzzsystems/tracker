const db = require('../src/config/database');

async function fixMoreConstraints() {
  console.log('Fixing designations company_id default...');
  await db.query(`ALTER TABLE designations ALTER COLUMN company_id DROP NOT NULL`);
  await db.query(`ALTER TABLE designations ALTER COLUMN company_id DROP DEFAULT`);

  // Also check employees, attendance
  const tables = ['employees', 'attendance'];
  for (const t of tables) {
    const res = await db.query(`
      SELECT column_name, is_nullable, column_default 
      FROM information_schema.columns 
      WHERE table_name = '${t}' AND column_name IN ('company_id', 'branch_id')
    `);
    console.log(`\n${t}:`);
    res.rows.forEach(r => console.log(`  ${r.column_name}: nullable=${r.is_nullable}, default=${r.column_default}`));
  }

  console.log('\nDone!');
}
fixMoreConstraints().catch(console.error);
