const db = require('../src/config/database');

async function check() {
  const res = await db.query(`
    SELECT column_name, is_nullable, column_default 
    FROM information_schema.columns 
    WHERE table_name = 'departments' 
    ORDER BY ordinal_position
  `);
  console.log('departments nullable:');
  res.rows.forEach(r => console.log(r.column_name, '-', r.is_nullable, '-', r.column_default));
}
check().catch(console.error);
