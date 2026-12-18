require('dotenv').config();
const { Client } = require('pg');
const client = new Client();
client.connect()
  .then(() => client.query('SELECT name FROM roles'))
  .then(r => console.log('ROLES:', r.rows))
  .then(() => client.query("SELECT u.email, r.name as role FROM users u JOIN roles r ON u.role_id = r.id WHERE u.email='superadmin@payroll.com'"))
  .then(r => console.log('USER:', r.rows))
  .finally(() => client.end());
