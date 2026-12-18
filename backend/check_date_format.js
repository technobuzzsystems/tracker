const db = require('./src/config/database');
db.query("SELECT date, date::text AS attendance_date, date::date::text AS date_only FROM attendance LIMIT 1")
  .then(res => console.log(res.rows))
  .catch(console.error)
  .finally(() => process.exit(0));
