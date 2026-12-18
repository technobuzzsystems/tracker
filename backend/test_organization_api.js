const dotenv = require('dotenv');
dotenv.config();

const BASE_URL = `http://localhost:${process.env.PORT || 3000}/api/v1`;

const runTests = async () => {
  try {
    const loginRes = await fetch(`${BASE_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@company.com', password: 'Admin@123' }),
    });
    const loginData = await loginRes.json();
    const token = loginData.data.token;

    const endpoints = ['roles', 'departments', 'designations'];
    for (const endpoint of endpoints) {
      const res = await fetch(`${BASE_URL}/organization/${endpoint}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();
      console.log(`✅ ${endpoint.toUpperCase()} fetched:`, data.data.length);
    }
  } catch (error) {
    console.error('❌ Failed:', error.message);
  }
};

runTests();
