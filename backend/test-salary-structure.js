/**
 * Test script for Salary Structure module
 * Tests: POST, GET, PATCH /api/v1/employees/:id/salary-structure
 */
require('dotenv').config();
const http = require('http');

const BASE = 'http://localhost:3000/api/v1';

function request(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      method,
      hostname: 'localhost',
      port: 3000,
      path,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function run() {
  console.log('=== Salary Structure Module Tests ===\n');

  // 1. Login
  console.log('1. Logging in as Admin...');
  const login = await request('POST', '/api/v1/auth/login', {
    email: 'admin@company.com',
    password: 'Admin@123',
  });
  const token = login.body.token || login.body.data?.token || login.body.data?.accessToken;
  if (!token) {
    console.log('   Login response:', JSON.stringify(login.body, null, 2));
    console.log('   ⚠️  Could not get token. Check admin credentials.');
    return;
  }
  console.log('   ✅ Logged in. Token obtained.\n');

  // 2. Get first active employee
  console.log('2. Fetching first active employee...');
  const empList = await request('GET', '/api/v1/employees?status=active&limit=1', null, token);
  const employees = empList.body.data?.employees;
  if (!employees || employees.length === 0) {
    console.log('   ⚠️  No active employees found. Seed employees first.');
    return;
  }
  const employeeId = employees[0].id;
  console.log(`   ✅ Using employee: ${employees[0].first_name} ${employees[0].last_name} (${employeeId})\n`);

  // 3. Assign salary structure
  console.log('3. POST /api/v1/employees/:id/salary-structure');
  const postBody = { basic: 15000, hra: 7500, allowances: 5000 };
  console.log('   Request body:', JSON.stringify(postBody));
  const post = await request('POST', `/api/v1/employees/${employeeId}/salary-structure`, postBody, token);
  console.log(`   Status: ${post.status}`);
  console.log('   Response:', JSON.stringify(post.body, null, 2));

  // 4. Test duplicate prevention
  console.log('\n4. POST again (expect 409 Conflict)...');
  const postDup = await request('POST', `/api/v1/employees/${employeeId}/salary-structure`, postBody, token);
  console.log(`   Status: ${postDup.status} (expected 409)`);
  console.log('   Response:', JSON.stringify(postDup.body, null, 2));

  // 5. GET salary structure
  console.log('\n5. GET /api/v1/employees/:id/salary-structure');
  const get = await request('GET', `/api/v1/employees/${employeeId}/salary-structure`, null, token);
  console.log(`   Status: ${get.status}`);
  console.log('   Response:', JSON.stringify(get.body, null, 2));

  // 6. PATCH salary structure
  console.log('\n6. PATCH /api/v1/employees/:id/salary-structure');
  const patchBody = { basic: 18000, hra: 9000 };
  console.log('   Request body:', JSON.stringify(patchBody));
  const patch = await request('PATCH', `/api/v1/employees/${employeeId}/salary-structure`, patchBody, token);
  console.log(`   Status: ${patch.status}`);
  console.log('   Response:', JSON.stringify(patch.body, null, 2));

  // 7. Validation check (basic = 0 should fail)
  console.log('\n7. POST with basic=0 (expect 400 validation error)...');
  const invalid = await request('POST', `/api/v1/employees/${employeeId}/salary-structure`, { basic: 0, hra: 100 }, token);
  console.log(`   Status: ${invalid.status} (expected 400)`);
  console.log('   Response:', JSON.stringify(invalid.body, null, 2));

  // 8. GET on non-existent employee (expect 404)
  console.log('\n8. GET with invalid UUID (expect 400)...');
  const notfound = await request('GET', '/api/v1/employees/00000000-0000-0000-0000-000000000000/salary-structure', null, token);
  console.log(`   Status: ${notfound.status} (expected 404)`);
  console.log('   Response:', JSON.stringify(notfound.body, null, 2));

  console.log('\n=== Tests Complete ===');
}

run().catch(console.error);
