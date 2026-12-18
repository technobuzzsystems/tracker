const db = require('./src/config/database');
const bcrypt = require('bcrypt');

async function testLogin() {
  try {
    const res = await db.query("SELECT password_hash FROM users WHERE email = 'shalinighanwat2003@gmail.com'");
    if (res.rows.length === 0) {
      console.log('User not found!');
    } else {
      const hash = res.rows[0].password_hash;
      const pass1 = await bcrypt.compare('Welcome@123', hash);
      const pass2 = await bcrypt.compare('Admin@123', hash);
      console.log('Welcome@123 match:', pass1);
      console.log('Admin@123 match:', pass2);
    }
  } catch (err) {
    console.error(err);
  } finally {
    process.exit();
  }
}
testLogin();
