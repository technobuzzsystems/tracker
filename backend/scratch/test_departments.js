require('dotenv').config();
const db = require('../src/config/database');
const jwt = require('jsonwebtoken');
const http = require('http');

async function run() {
  const user = await db.query("SELECT id FROM users WHERE email='superadmin@payroll.com'");
  const token = jwt.sign({id: user.rows[0].id}, process.env.JWT_SECRET);
  
  // Get a valid company ID
  const companies = await db.query("SELECT id FROM companies WHERE deleted_at IS NULL LIMIT 1");
  const companyId = companies.rows[0]?.id;
  console.log('Using company ID:', companyId);

  // Test GET departments
  const req1 = http.request('http://localhost:3000/api/v1/departments', {
    method: 'GET',
    headers: { Authorization: 'Bearer ' + token }
  }, r => {
    let d = '';
    r.on('data', c => d+=c);
    r.on('end', () => {
      const parsed = JSON.parse(d);
      console.log('GET DEPARTMENTS STATUS:', r.statusCode, '| Count:', parsed?.data?.departments?.length);
    });
  });
  req1.end();

  // Test POST department with a valid companyId
  await new Promise(res => setTimeout(res, 300));
  const body = JSON.stringify({ name: 'Test Department ' + Date.now(), companyId });
  const req2 = http.request('http://localhost:3000/api/v1/departments', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
  }, r => {
    let d = '';
    r.on('data', c => d+=c);
    r.on('end', () => console.log('\nPOST DEPARTMENT STATUS:', r.statusCode, '\nDATA:', d.substring(0, 500)));
  });
  req2.write(body);
  req2.end();
}
run().catch(console.error);
