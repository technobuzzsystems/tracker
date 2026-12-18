const db = require('./src/config/database');
async function run() {
  try {
    const res = await db.query('SELECT * FROM loan_types');
    console.log(JSON.stringify(res.rows, null, 2));
    process.exit(0);
  } catch (e) {
    console.error(e);
    process.exit(1);
  }
}
run();
