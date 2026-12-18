const db = require('./src/config/database');

async function checkUsers() {
  try {
    console.log('=== CHECKING USERS IN DATABASE ===');
    const res = await db.query('SELECT id, email, first_name, last_name, role_id FROM users LIMIT 5');
    console.log('Users:', res.rows);
    
    console.log('\n=== CHECKING ROLES ===');
    const roles = await db.query('SELECT * FROM roles');
    console.log('Roles:', roles.rows);
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

checkUsers();
