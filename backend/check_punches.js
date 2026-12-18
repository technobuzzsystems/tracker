const { Pool } = require('pg'); 
require('dotenv').config(); 
const pool = new Pool({ 
  host: process.env.DB_HOST, 
  port: process.env.DB_PORT, 
  user: process.env.DB_USER, 
  password: process.env.DB_PASSWORD, 
  database: process.env.DB_NAME 
}); 

pool.query("SELECT * FROM biometric_punch_logs WHERE employee_code = 'EMP001' AND punch_date IN ('2026-08-31', '2026-08-01')")
  .then(r => { 
    console.log('Punches:', r.rows); 
    pool.end(); 
  });
