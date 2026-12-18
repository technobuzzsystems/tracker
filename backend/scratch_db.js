const db = require('./src/config/database');
db.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'attendance'").then(r => {
  console.log(r.rows);
  process.exit(0);
});
