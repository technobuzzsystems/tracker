require('dotenv').config();
const db = require('../src/config/database');
const jwt = require('jsonwebtoken');
const http = require('http');

async function run() {
  const user = await db.query("SELECT id FROM users WHERE email='superadmin@payroll.com'");
  const token = jwt.sign({id: user.rows[0].id}, process.env.JWT_SECRET);
  http.get('http://localhost:3000/api/v1/employees?page=1&limit=10', {headers: {Authorization: 'Bearer ' + token}}, r => {
    let d = '';
    r.on('data', c => d+=c);
    r.on('end', () => console.log('EMPLOYEES STATUS:', r.statusCode, 'DATA:', d));
  });
  http.get('http://localhost:3000/api/v1/attendance?page=1&limit=1000', {headers: {Authorization: 'Bearer ' + token}}, r => {
    let d = '';
    r.on('data', c => d+=c);
    r.on('end', () => console.log('ATTENDANCE STATUS:', r.statusCode, 'DATA:', d));
  });
}
run();
