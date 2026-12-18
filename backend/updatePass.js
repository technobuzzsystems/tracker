const db = require('./src/config/database');
const bcrypt = require('bcrypt');

async function run() {
  try {
    const r = await db.query("SELECT id, email, first_name FROM users WHERE first_name ILIKE '%vaishnavi%'");
    console.table(r.rows);
    
    if (r.rows.length > 0) {
      const email = r.rows[0].email;
      const hash = await bcrypt.hash('Welcome@123', 10);
      const res = await db.query('UPDATE users SET password_hash = $1 WHERE email = $2 RETURNING id, email', [hash, email]);
      console.log('Updated user:', res.rows[0].email);
    }
  } catch(e) {
    console.error(e);
  } finally {
    process.exit(0);
  }
}
run();
