const { Pool } = require('pg');
const pool = new Pool({
  user: 'postgres',
  host: 'localhost',
  database: 'payroll_db',
  password: 'root',
  port: 5432,
});

pool.query(`UPDATE shifts SET weekly_off = '["saturday", "sunday"]'`, (err, res) => {
  if (err) {
    console.error(err);
  } else {
    console.log('Updated ' + res.rowCount + ' shifts to have saturday and sunday off.');
  }
  pool.end();
});
