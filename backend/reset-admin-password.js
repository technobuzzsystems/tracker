const bcrypt = require('bcrypt');
const db = require('./src/config/database');

async function resetPassword() {
  try {
    const newPassword = 'admin123';
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    
    console.log('=== RESETTING ADMIN PASSWORD ===');
    console.log('New password:', newPassword);
    console.log('Hashed password:', hashedPassword);
    
    const res = await db.query(
      'UPDATE users SET password_hash = $1 WHERE email = $2 RETURNING id, email',
      [hashedPassword, 'admin@company.com']
    );
    
    console.log('Updated user:', res.rows[0]);
    console.log('Password reset successfully!');
    
    process.exit(0);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

resetPassword();
