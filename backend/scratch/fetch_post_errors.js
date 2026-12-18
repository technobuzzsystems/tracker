require('dotenv').config();
const db = require('../src/config/database');
const jwt = require('jsonwebtoken');
const http = require('http');

async function run() {
  const user = await db.query("SELECT id FROM users WHERE email='superadmin@payroll.com'");
  const token = jwt.sign({id: user.rows[0].id}, process.env.JWT_SECRET);
  
  const postData = JSON.stringify({
    name: 'Test Company',
    email: 'test@company.com'
  });
  const req1 = http.request('http://localhost:3000/api/v1/companies', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      'Content-Length': postData.length
    }
  }, r => {
    let d = '';
    r.on('data', c => d+=c);
    r.on('end', () => console.log('POST COMPANIES STATUS:', r.statusCode, 'DATA:', d));
  });
  req1.write(postData);
  req1.end();

  const postDataBranch = JSON.stringify({
    branchName: 'Test Branch',
    branchCode: 'TB-01',
    companyId: '00000000-0000-0000-0000-000000000000'
  });
  const req2 = http.request('http://localhost:3000/api/v1/branches', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + token,
      'Content-Type': 'application/json',
      'Content-Length': postDataBranch.length
    }
  }, r => {
    let d = '';
    r.on('data', c => d+=c);
    r.on('end', () => console.log('POST BRANCHES STATUS:', r.statusCode, 'DATA:', d));
  });
  req2.write(postDataBranch);
  req2.end();
}
run();
