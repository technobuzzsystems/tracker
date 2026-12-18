require('dotenv').config();
const db = require('../src/config/database');

async function checkRoles() {
  try {
    const roles = await db.query('SELECT name FROM roles');
    console.log('ROLES:', roles.rows);
    
    const user = await db.query("SELECT u.email, r.name as role FROM users u JOIN roles r ON u.role_id = r.id WHERE u.email='superadmin@payroll.com'");
    console.log('USER:', user.rows);
  } catch(e) {
    console.error(e);
  } finally {
    process.exit(0);
  }
}

checkRoles();
