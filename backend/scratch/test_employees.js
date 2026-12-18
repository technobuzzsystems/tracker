require('dotenv').config();
const db = require('../src/config/database');
const jwt = require('jsonwebtoken');
const http = require('http');

async function run() {
  const user = await db.query("SELECT id FROM users WHERE email='superadmin@payroll.com'");
  const token = jwt.sign({id: user.rows[0].id}, process.env.JWT_SECRET);
  
  // Get valid IDs
  const company = await db.query("SELECT id FROM companies WHERE deleted_at IS NULL LIMIT 1");
  const dept = await db.query("SELECT id FROM departments WHERE deleted_at IS NULL LIMIT 1");
  const desig = await db.query("SELECT id FROM designations WHERE deleted_at IS NULL LIMIT 1");
  const role = await db.query("SELECT id FROM roles WHERE deleted_at IS NULL LIMIT 1");

  const companyId = company.rows[0]?.id;
  const deptId = dept.rows[0]?.id;
  const desigId = desig.rows[0]?.id;
  const roleId = role.rows[0]?.id;

  console.log('IDs:', { companyId, deptId, desigId, roleId });

  // Test GET employees
  const req1 = http.request('http://localhost:3000/api/v1/employees', {
    method: 'GET',
    headers: { Authorization: 'Bearer ' + token }
  }, r => {
    let d = '';
    r.on('data', c => d+=c);
    r.on('end', () => {
      const p = JSON.parse(d);
      console.log('GET EMPLOYEES:', r.statusCode, '| Count:', p?.data?.employees?.length);
    });
  });
  req1.end();

  await new Promise(res => setTimeout(res, 500));

  // Test POST employee
  const body = JSON.stringify({
    firstName: 'Test',
    lastName: 'User',
    email: `test.user.${Date.now()}@example.com`,
    roleId,
    departmentId: deptId,
    designationId: desigId,
    hireDate: new Date().toISOString(),
    joiningDate: new Date().toISOString(),
    employmentType: 'full-time',
    salaryType: 'monthly',
    baseSalary: 50000,
    status: 'active',
    companyId
  });

  const req2 = http.request('http://localhost:3000/api/v1/employees', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) }
  }, r => {
    let d = '';
    r.on('data', c => d+=c);
    r.on('end', () => console.log('\nPOST EMPLOYEE:', r.statusCode, '\nDATA:', d.substring(0, 800)));
  });
  req2.write(body);
  req2.end();
}
run().catch(console.error);
