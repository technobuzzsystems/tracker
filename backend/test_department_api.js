const dotenv = require('dotenv');
dotenv.config();

const BASE_URL = `http://localhost:${process.env.PORT || 3000}/api/v1`;
let adminToken = '';
let createdDepartmentId = '';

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

const testCreateDepartment = async () => {
  try {
    console.log('\nTesting POST /departments...');
    const response = await fetch(`${BASE_URL}/departments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        departmentCode: `DEPT-${Date.now()}`,
        name: `Test Department ${Date.now()}`,
        description: 'A test department for API verification'
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    console.log('✅ Department created successfully');
    createdDepartmentId = data.data.id;
  } catch (error) {
    console.error('❌ Failed to create department:', error.message);
  }
};

const testGetAllDepartments = async () => {
  try {
    console.log('\nTesting GET /departments (with pagination and search)...');
    const response = await fetch(`${BASE_URL}/departments?page=1&limit=5&search=Test`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    
    if (data.data.pagination && Array.isArray(data.data.departments)) {
      console.log('✅ Departments list retrieved successfully with pagination');
      console.log('   Total found:', data.data.pagination.total);
    } else {
      console.log('❌ Invalid pagination response format');
    }
  } catch (error) {
    console.error('❌ Failed to get departments:', error.message);
  }
};

const testGetDepartmentById = async () => {
  if (!createdDepartmentId) return;
  try {
    console.log('\nTesting GET /departments/:id...');
    const response = await fetch(`${BASE_URL}/departments/${createdDepartmentId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    console.log('✅ Single department retrieved successfully');
  } catch (error) {
    console.error('❌ Failed to get single department:', error.message);
  }
};

const testUpdateDepartment = async () => {
  if (!createdDepartmentId) return;
  try {
    console.log('\nTesting PATCH /departments/:id...');
    const response = await fetch(`${BASE_URL}/departments/${createdDepartmentId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        name: `Updated Dept ${Date.now()}`
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    if (data.data.name.startsWith('Updated Dept')) {
      console.log('✅ Department updated successfully');
    }
  } catch (error) {
    console.error('❌ Failed to update department:', error.message);
  }
};

const testDeleteDepartment = async () => {
  if (!createdDepartmentId) return;
  try {
    console.log('\nTesting DELETE /departments/:id (Soft delete)...');
    const response = await fetch(`${BASE_URL}/departments/${createdDepartmentId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    console.log('✅ Department soft deleted successfully');
    
    // Verify soft delete worked (should be 404)
    const checkRes = await fetch(`${BASE_URL}/departments/${createdDepartmentId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (checkRes.status === 404) {
      console.log('✅ Verified department is no longer accessible (404)');
    } else {
      console.log('❌ Department still accessible after delete');
    }
  } catch (error) {
    console.error('❌ Failed to delete department:', error.message);
  }
};

const runTests = async () => {
  console.log('Starting Department API Tests...');
  await getAdminToken();
  
  await testCreateDepartment();
  await testGetAllDepartments();
  await testGetDepartmentById();
  await testUpdateDepartment();
  await testDeleteDepartment();
  
  console.log('\nAll tests completed.');
  process.exit(0);
};

runTests();
