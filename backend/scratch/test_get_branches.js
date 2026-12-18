require('dotenv').config();
const db = require('../src/config/database');
const jwt = require('jsonwebtoken');
const http = require('http');

async function run() {
  const user = await db.query("SELECT id FROM users WHERE email='superadmin@payroll.com'");
  const token = jwt.sign({id: user.rows[0].id}, process.env.JWT_SECRET);
  
  const req = http.request('http://localhost:3000/api/v1/branches', {
    method: 'GET',
    headers: {
      Authorization: 'Bearer ' + token
    }
  }, r => {
    let d = '';
    r.on('data', c => d+=c);
    r.on('end', () => console.log('GET BRANCHES STATUS:', r.statusCode, 'DATA:', d));
  });
  req.end();
}
run();
