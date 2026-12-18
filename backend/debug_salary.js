const dotenv = require('dotenv');
dotenv.config();
const BASE_URL = `http://localhost:${process.env.PORT || 3000}/api/v1`;

const run = async () => {
  const response = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@company.com', password: 'Admin@123' }),
  });
  const data = await response.json();
  const token = data.data.token;

  const db = require('./src/config/database');
  const roleRes = await db.query('SELECT id FROM roles WHERE name = \'HR\' LIMIT 1');
  const deptRes = await db.query('SELECT id FROM departments LIMIT 1');
  const desigRes = await db.query('SELECT id FROM designations LIMIT 1');
  
  const roleId = roleRes.rows[0].id;
  const departmentId = deptRes.rows[0].id;
  const designationId = desigRes.rows[0].id;

  console.log('Got token, sending negative base salary request...');
  
  try {
    const res = await fetch(`${BASE_URL}/employees`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        firstName: 'Test', lastName: 'Emp', roleId, departmentId, designationId,
        hireDate: '2023-01-01', employmentType: 'full_time', status: 'active',
        employeeCode: `EMP-X`, email: `testx@company.com`,
        salaryType: 'monthly', baseSalary: -100
      }),
    });
    console.log(res.status, await res.text());
  } catch (err) {
    console.error('Fetch failed:', err.message);
  }
};
run();
