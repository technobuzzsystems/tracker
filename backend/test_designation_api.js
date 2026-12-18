const dotenv = require('dotenv');
dotenv.config();

const BASE_URL = `http://localhost:${process.env.PORT || 3000}/api/v1`;
let adminToken = '';
let createdDesignationId = '';
let departmentId = '';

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
  const deptRes = await db.query('SELECT id FROM departments LIMIT 1');
  if (deptRes.rows.length) departmentId = deptRes.rows[0].id;
};

const testCreateDesignation = async () => {
  try {
    console.log('\nTesting POST /designations...');
    const response = await fetch(`${BASE_URL}/designations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        designationCode: `DES-${Date.now()}`,
        title: `Test Designation ${Date.now()}`,
        departmentId,
        level: 3
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    console.log('✅ Designation created successfully');
    createdDesignationId = data.data.id;
  } catch (error) {
    console.error('❌ Failed to create designation:', error.message);
  }
};

const testGetAllDesignations = async () => {
  try {
    console.log('\nTesting GET /designations (with pagination and search)...');
    const response = await fetch(`${BASE_URL}/designations?page=1&limit=5&search=Test`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    
    if (data.data.pagination && Array.isArray(data.data.designations)) {
      console.log('✅ Designations list retrieved successfully with pagination');
      console.log('   Total found:', data.data.pagination.total);
    } else {
      console.log('❌ Invalid pagination response format');
    }
  } catch (error) {
    console.error('❌ Failed to get designations:', error.message);
  }
};

const testGetDesignationById = async () => {
  if (!createdDesignationId) return;
  try {
    console.log('\nTesting GET /designations/:id...');
    const response = await fetch(`${BASE_URL}/designations/${createdDesignationId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    console.log('✅ Single designation retrieved successfully');
  } catch (error) {
    console.error('❌ Failed to get single designation:', error.message);
  }
};

const testUpdateDesignation = async () => {
  if (!createdDesignationId) return;
  try {
    console.log('\nTesting PATCH /designations/:id...');
    const response = await fetch(`${BASE_URL}/designations/${createdDesignationId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        title: `Updated Desig ${Date.now()}`
      }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    if (data.data.title.startsWith('Updated Desig')) {
      console.log('✅ Designation updated successfully');
    }
  } catch (error) {
    console.error('❌ Failed to update designation:', error.message);
  }
};

const testDeleteDesignation = async () => {
  if (!createdDesignationId) return;
  try {
    console.log('\nTesting DELETE /designations/:id (Soft delete)...');
    const response = await fetch(`${BASE_URL}/designations/${createdDesignationId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = await response.json();
    if (!response.ok) throw new Error(JSON.stringify(data));
    console.log('✅ Designation soft deleted successfully');
    
    // Verify soft delete worked (should be 404)
    const checkRes = await fetch(`${BASE_URL}/designations/${createdDesignationId}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (checkRes.status === 404) {
      console.log('✅ Verified designation is no longer accessible (404)');
    } else {
      console.log('❌ Designation still accessible after delete');
    }
  } catch (error) {
    console.error('❌ Failed to delete designation:', error.message);
  }
};

const runTests = async () => {
  console.log('Starting Designation API Tests...');
  await getAdminToken();
  await getDependencies();
  
  if (!departmentId) {
    console.error('❌ Missing required dependencies (Department). Make sure seeds are run.');
    return;
  }
  
  await testCreateDesignation();
  await testGetAllDesignations();
  await testGetDesignationById();
  await testUpdateDesignation();
  await testDeleteDesignation();
  
  console.log('\nAll tests completed.');
  process.exit(0);
};

runTests();
