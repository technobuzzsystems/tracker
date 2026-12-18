

async function testApi() {
  console.log('Testing /api/v1/auth/login ...');
  
  // Test valid login
  const loginRes = await fetch('http://localhost:3000/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@company.com', password: 'Admin@123' })
  });
  
  const loginData = await loginRes.json();
  console.log('Login Response:', JSON.stringify(loginData, null, 2));
  
  if (!loginData.success || !loginData.data.token) {
    console.error('Failed to get token');
    process.exit(1);
  }
  
  const token = loginData.data.token;
  
  // Test getMe
  console.log('\nTesting /api/v1/auth/me ...');
  const meRes = await fetch('http://localhost:3000/api/v1/auth/me', {
    method: 'GET',
    headers: { 
      'Authorization': `Bearer ${token}` 
    }
  });
  
  const meData = await meRes.json();
  console.log('GetMe Response:', JSON.stringify(meData, null, 2));

  // Test invalid login
  console.log('\nTesting Invalid Login ...');
  const invalidRes = await fetch('http://localhost:3000/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@company.com', password: 'WrongPassword' })
  });
  
  const invalidData = await invalidRes.json();
  console.log('Invalid Login Response:', JSON.stringify(invalidData, null, 2));
  
  process.exit(0);
}

testApi();
