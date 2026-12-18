const bcrypt = require('bcrypt');
const { Client } = require('pg');
require('dotenv').config();

const run = async () => {
  const client = new Client({
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '1234',
    database: process.env.DB_NAME || 'payroll_db'
  });
  await client.connect();
  const hash = await bcrypt.hash('Admin@123', 12);
  await client.query('UPDATE users SET password = $1', [hash]);
  console.log('All passwords updated to Admin@123');
  await client.end();
};
run().catch(console.error);
