const dotenv = require('dotenv');
dotenv.config();

const BASE_URL = `http://localhost:${process.env.PORT || 3000}/api/v1`;
let adminToken = '';
let roleId = '';
let departmentId = '';
let designationId = '';

const getAdminToken = async () => {
  const response = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@company.com', password: 'Admin@123' }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(JSON.stringify(data));
  adminToken = data.data.token;
};

const getDependencies = async () => {
  const db = require('./src/config/database');
  const roleRes = await db.query('SELECT id FROM roles WHERE name = \'HR\' LIMIT 1');
  if (roleRes.rows.length) roleId = roleRes.rows[0].id;
  const deptRes = await db.query('SELECT id FROM departments LIMIT 1');
  if (deptRes.rows.length) departmentId = deptRes.rows[0].id;
  const desigRes = await db.query('SELECT id FROM designations LIMIT 1');
  if (desigRes.rows.length) designationId = desigRes.rows[0].id;
};

const makeRequest = async (method, url, body) => {
  await new Promise(resolve => setTimeout(resolve, 200));
  const response = await fetch(`${BASE_URL}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: response.status, data: await response.json() };
};

const runTests = async () => {
  await getAdminToken();
  await getDependencies();
  
  let passed = 0;
  let failed = 0;
  
  const assert = (condition, msg) => {
    if (condition) { console.log(`✅ ${msg}`); passed++; }
    else { console.error(`❌ ${msg}`); failed++; }
  };

  const getBaseBody = () => ({
    firstName: 'Test', lastName: 'Emp', roleId, departmentId, designationId,
    hireDate: '2023-01-01', employmentType: 'full_time', status: 'active',
    employeeCode: `EMP-${Date.now()}-${Math.random()}`.substring(0, 50),
    email: `test${Date.now()}${Math.random()}@company.com`
  });

  // B. Create employee with monthly baseSalary.
  let resB = await makeRequest('POST', '/employees', { ...getBaseBody(), salaryType: 'monthly', baseSalary: 30000.50 });
  assert(resB.status === 201 && resB.data.data.base_salary == 30000.5, 'B. Create employee with monthly baseSalary');
  const empIdMonthly = resB.data.data.id;

  // C. Create employee with hourly baseSalary.
  let resC = await makeRequest('POST', '/employees', { ...getBaseBody(), salaryType: 'hourly', baseSalary: 500.00 });
  assert(resC.status === 201 && resC.data.data.base_salary == 500, 'C. Create employee with hourly baseSalary');

  // D. Create employee with annual baseSalary.
  let resD = await makeRequest('POST', '/employees', { ...getBaseBody(), salaryType: 'annual', baseSalary: 600000 });
  assert(resD.status === 201 && resD.data.data.base_salary == 600000, 'D. Create employee with annual baseSalary');

  // E. Create employee without baseSalary -> must fail.
  let resE = await makeRequest('POST', '/employees', { ...getBaseBody(), salaryType: 'monthly' });
  assert(resE.status === 400 && resE.data.message.includes('Base salary is required'), 'E. Create employee without baseSalary fails');

  // F. Create employee with baseSalary = 0 -> must fail.
  let resF = await makeRequest('POST', '/employees', { ...getBaseBody(), salaryType: 'monthly', baseSalary: 0 });
  assert(resF.status === 400 && resF.data.message.includes('greater than 0'), 'F. Create employee with baseSalary = 0 fails');

  // G. Create employee with negative baseSalary -> must fail.
  let resG = await makeRequest('POST', '/employees', { ...getBaseBody(), salaryType: 'monthly', baseSalary: -100 });
  assert(resG.status === 400, 'G. Create employee with negative baseSalary fails');

  // H. Create employee with more than 2 decimal places -> must fail.
  let resH = await makeRequest('POST', '/employees', { ...getBaseBody(), salaryType: 'monthly', baseSalary: 100.123 });
  assert(resH.status === 400 && resH.data.message.includes('maximum of 2 decimal places'), 'H. Create employee with more than 2 decimal places fails');

  // I. Create employee with value exceeding NUMERIC(12,2) -> must fail.
  let resI = await makeRequest('POST', '/employees', { ...getBaseBody(), salaryType: 'monthly', baseSalary: 100000000000 });
  assert(resI.status === 400, 'I. Create employee with value exceeding NUMERIC(12,2) fails');

  // J. GET employee by ID returns salaryType and baseSalary correctly.
  let resJ = await makeRequest('GET', `/employees/${empIdMonthly}`);
  assert(resJ.status === 200 && resJ.data.data.salary_type === 'monthly' && resJ.data.data.base_salary == 30000.5, 'J. GET employee by ID returns salaryType and baseSalary');

  // K. Employee List returns salary information correctly.
  let resK = await makeRequest('GET', '/employees?limit=50');
  const foundInList = resK.data.data.employees.find(e => e.id === empIdMonthly);
  assert(resK.status === 200 && foundInList && foundInList.salary_type === 'monthly' && foundInList.base_salary == 30000.5, 'K. Employee List returns salary information');

  // L. PATCH baseSalary successfully.
  let resL = await makeRequest('PATCH', `/employees/${empIdMonthly}`, { baseSalary: 35000.75 });
  assert(resL.status === 200 && resL.data.data.base_salary == 35000.75, 'L. PATCH baseSalary successfully');

  // M. PATCH without baseSalary preserves the existing salary.
  let resM = await makeRequest('PATCH', `/employees/${empIdMonthly}`, { status: 'on_leave' });
  assert(resM.status === 200 && resM.data.data.base_salary == 35000.75 && resM.data.data.status === 'on_leave', 'M. PATCH without baseSalary preserves existing salary');

  // N. Existing employee records with NULL base_salary remain readable.
  // We'll just update an existing employee to have NULL base_salary.
  const db = require('./src/config/database');
  await db.query('UPDATE employees SET base_salary = NULL WHERE id = $1', [empIdMonthly]);
  let resNRead = await makeRequest('GET', `/employees/${empIdMonthly}`);
  assert(resNRead.status === 200 && resNRead.data.data.base_salary === null, 'N. Existing employee records with NULL base_salary remain readable');

  console.log(`\nTests completed. Passed: ${passed}, Failed: ${failed}`);
  process.exit(failed === 0 ? 0 : 1);
};

runTests();
