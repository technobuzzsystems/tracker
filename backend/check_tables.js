const db = require('./src/config/database');
db.query("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'")
  .then(r => {
    console.log(r.rows.map(c => c.table_name));
    process.exit(0);
  }).catch(console.error);
