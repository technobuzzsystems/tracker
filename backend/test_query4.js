const db = require('./src/config/database');

async function testQuery() {
  try {
    const res = await db.query('SELECT * FROM attendance');
    console.log(res.rows);
  } catch (err) {
    console.error(err);
  }
  process.exit(0);
}

testQuery();
