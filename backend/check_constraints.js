const db = require('./src/config/database');
db.query("SELECT constraint_name, table_name FROM information_schema.table_constraints WHERE table_name = 'attendance' AND constraint_type = 'UNIQUE'")
  .then(res => console.log(res.rows))
  .catch(console.error)
  .finally(() => process.exit(0));
