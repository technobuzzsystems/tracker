const db = require('../src/config/database');

async function checkSchemas() {
  const tables = ['departments', 'designations', 'employees', 'attendance'];
  for (const table of tables) {
    const res = await db.query(`SELECT column_name FROM information_schema.columns WHERE table_name = '${table}' ORDER BY ordinal_position`);
    console.log(`\n=== ${table} columns ===`);
    console.log(res.rows.map(r => r.column_name).join(', '));
  }
}
checkSchemas().catch(console.error);
