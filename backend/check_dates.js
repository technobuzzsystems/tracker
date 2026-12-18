const { Pool } = require('pg'); 
require('dotenv').config(); 
const pool = new Pool({ 
  host: process.env.DB_HOST, 
  port: process.env.DB_PORT, 
  user: process.env.DB_USER, 
  password: process.env.DB_PASSWORD, 
  database: process.env.DB_NAME 
}); 

pool.query("SELECT date::text FROM attendance WHERE employee_id = (SELECT id FROM employees WHERE employee_code = 'EMP001') AND date >= '2026-08-01' AND date <= '2026-08-31' ORDER BY date ASC")
  .then(r => { 
    const expected = Array.from({length: 31}, (_, i) => '2026-08-' + String(i+1).padStart(2, '0')); 
    const actual = r.rows.map(x => x.date); 
    const missing = expected.filter(d => !actual.includes(d)); 
    console.log('Missing dates in DB:', missing); 
    pool.end(); 
  });
