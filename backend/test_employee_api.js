const dotenv = require('dotenv');
dotenv.config();

const BASE_URL = `http://localhost:${process.env.PORT || 3000}/api/v1`;
let adminToken = '';
let createdEmployeeId = '';
let roleId = '';
let departmentId = '';
let designationId = '';

const getAdminToken = async () => {
  try {
    const response = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@company.com',
        password: 'Admin@123',
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    adminToken = data.data.token;
    console.log('✅ Successfully retrieved admin token');
  } catch (error) {
    console.error('❌ Failed to login as admin:', error.message);
    process.exit(1);
  }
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

const testCreateEmployee = async () => {
  try {
    console.log('\nTesting POST /employees...');
    const response = await fetch(`${BASE_URL}/employees`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        firstName: 'Test',
        lastName: 'Employee',
        email: `test.employee.${Date.now()}@company.com`,
        roleId,
        employeeCode: `EMP-TEST-${Date.now()}`,
        departmentId,
        designationId,
        hireDate: '2023-01-01',
        employmentType: 'full_time',
        salaryType: 'monthly',
        baseSalary: 50000.00,
        status: 'active'
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    console.log('✅ Employee created successfully');
    createdEmployeeId = data.data.id;
  } catch (error) {
    console.error('❌ Failed to create employee:', error.message);
  }
};

const testGetAllEmployees = async () => {
  try {
    console.log('\nTesting GET /employees (with search and pagination)...');
    const response = await fetch(`${BASE_URL}/employees?page=1&limit=5&search=Test`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    
    if (data.data.pagination && data.data.employees.length >= 0) {
      console.log('✅ Employees list retrieved successfully with pagination');
      console.log('   Total found:', data.data.pagination.total);
    } else {
      console.log('❌ Invalid pagination response format');
    }
  } catch (error) {
    console.error('❌ Failed to get employees:', error.message);
  }
};

const testGetEmployeeById = async () => {
  if (!createdEmployeeId) return;
  try {
    console.log('\nTesting GET /employees/:id...');
    const response = await fetch(`${BASE_URL}/employees/${createdEmployeeId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    console.log('✅ Single employee retrieved successfully');
  } catch (error) {
    console.error('❌ Failed to get single employee:', error.message);
  }
};

const testUpdateEmployee = async () => {
  if (!createdEmployeeId) return;
  try {
    console.log('\nTesting PATCH /employees/:id...');
    const response = await fetch(`${BASE_URL}/employees/${createdEmployeeId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        firstName: 'UpdatedTest',
        status: 'on_leave'
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    if (data.data.first_name === 'UpdatedTest') {
      console.log('✅ Employee updated successfully');
    }
  } catch (error) {
    console.error('❌ Failed to update employee:', error.message);
  }
};

const testDeleteEmployee = async () => {
  if (!createdEmployeeId) return;
  try {
    console.log('\nTesting DELETE /employees/:id (Soft delete)...');
    const response = await fetch(`${BASE_URL}/employees/${createdEmployeeId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    console.log('✅ Employee deleted successfully');
    
    // Verify soft delete worked (should be 404)
    const checkRes = await fetch(`${BASE_URL}/employees/${createdEmployeeId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (checkRes.status === 404) {
      console.log('✅ Verified employee is no longer accessible (404)');
    } else {
      console.log('❌ Employee still accessible after delete');
    }
  } catch (error) {
    console.error('❌ Failed to delete employee:', error.message);
  }
};

const runTests = async () => {
  console.log('Starting Employee API Tests...');
  await getAdminToken();
  await getDependencies();
  
  if (!roleId || !departmentId || !designationId) {
    console.error('❌ Missing required dependencies (Role, Dept, Desig). Make sure seeds are run.');
    return;
  }
  
  await testCreateEmployee();
  await testGetAllEmployees();
  await testGetEmployeeById();
  await testUpdateEmployee();
  await testDeleteEmployee();
  
  console.log('\nAll tests completed.');
  process.exit(0);
};

runTests();
