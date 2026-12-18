const { Client } = require('pg');
require('dotenv').config();

const client = new Client({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '1234',
  database: process.env.DB_NAME || 'payroll_db'
});

client.connect().then(() => {
  return client.query("SELECT u.email, r.name as role FROM users u JOIN roles r ON u.role_id = r.id");
}).then(res => {
  console.log("Users:", res.rows);
}).finally(() => client.end());
