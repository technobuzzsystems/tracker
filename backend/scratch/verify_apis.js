require('dotenv').config();
const db = require('../src/config/database');
const jwt = require('jsonwebtoken');
const http = require('http');

async function test() {
  const user = await db.query("SELECT id FROM users WHERE email='superadmin@payroll.com'");
  const token = jwt.sign({id: user.rows[0].id}, process.env.JWT_SECRET);

  const req1 = http.request('http://localhost:3000/api/v1/branches', {
    method: 'GET',
    headers: { Authorization: 'Bearer ' + token }
  }, r => {
    let d = '';
    r.on('data', c => d+=c);
    r.on('end', () => {
      console.log('GET BRANCHES:', r.statusCode);
      const parsed = JSON.parse(d);
      console.log('Sample Branch:', parsed?.data?.branches?.[0]);
    });
  });
  req1.end();

  const req2 = http.request('http://localhost:3000/api/v1/companies', {
    method: 'GET',
    headers: { Authorization: 'Bearer ' + token }
  }, r => {
    let d = '';
    r.on('data', c => d+=c);
    r.on('end', () => {
      console.log('GET COMPANIES:', r.statusCode);
      const parsed = JSON.parse(d);
      console.log('Sample Company:', parsed?.data?.companies?.[0]);
    });
  });
  req2.end();
}
test().catch(console.error);
