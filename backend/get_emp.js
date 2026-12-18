const { Client } = require('pg');

async function getEmployees() {
  const client = new Client({
    host: 'localhost',
    port: 5432,
    user: 'postgres',
    password: '1234',
    database: 'payroll_db'
  });

  try {
    await client.connect();
    const res = await client.query('SELECT * FROM employees LIMIT 1');
    console.log(JSON.stringify(res.rows));
  } catch (err) {
    console.error(err);
  } finally {
    await client.end();
  }
}
getEmployees();
