const authService = require('./src/modules/auth/auth.service');

async function test() {
  try {
    console.log('Testing authService.login...');
    const result = await authService.login('superadmin@payroll.com', 'Admin@123');
    console.log('SUCCESS:', result);
  } catch (err) {
    console.error('ERROR OCCURRED:', err);
  }
  process.exit();
}

test();
