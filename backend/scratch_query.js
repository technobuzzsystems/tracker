const { Client } = require('pg');
const client = new Client({
  host: 'localhost',
  port: 5432,
  user: 'postgres',
  password: 'root',
  database: 'payroll_db'
});

async function run() {
  await client.connect();
  const res1 = await client.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'salary_structures'");
  console.log('salary_structures:', JSON.stringify(res1.rows, null, 2));
  const res2 = await client.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'payslips'");
  console.log('payslips:', JSON.stringify(res2.rows, null, 2));
  await client.end();
}
run().catch(console.error);
