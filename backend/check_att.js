const db = require('./src/config/database');
async function test() {
  const { rows } = await db.query(`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'attendance'`);
  console.log(rows);
  process.exit();
}
test();
