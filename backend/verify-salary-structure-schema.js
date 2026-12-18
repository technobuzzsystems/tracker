require('dotenv').config();
const { Pool } = require('pg');
const p = new Pool({
  host: process.env.DB_HOST,
  port: process.env.DB_PORT,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

p.query(
  "SELECT column_name, data_type FROM information_schema.columns WHERE table_name='salary_structures' ORDER BY ordinal_position"
).then(r => {
  console.log('salary_structures columns:', JSON.stringify(r.rows, null, 2));
  return p.query("SELECT COUNT(*) FROM salary_structures");
}).then(r2 => {
  console.log('Row count:', r2.rows[0].count);
  p.end();
}).catch(e => { console.error(e.message); p.end(); });
