const db = require('./src/config/database');
const bcrypt = require('bcrypt');

async function resetPasswords() {
  try {
    const adminPassHash = await bcrypt.hash('Admin@123', 10); // Not useful since hashes differ due to salt
    // Let's just update all users who have role 'employee'
    
    const temporaryPassword = 'Welcome@123';
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(temporaryPassword, salt);
    
    // Find role_id for employee
    const roleRes = await db.query("SELECT id FROM roles WHERE name ILIKE 'employee'");
    if (roleRes.rows.length > 0) {
       const roleId = roleRes.rows[0].id;
       await db.query("UPDATE users SET password_hash = $1 WHERE role_id = $2", [passwordHash, roleId]);
       console.log("All employee passwords reset to Welcome@123");
    }
  } catch (err) {
    console.error(err);
  } finally {
    process.exit();
  }
}
resetPasswords();
