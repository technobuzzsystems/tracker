const http = require('http');

const makeRequest = (options, postData) => {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: data ? JSON.parse(data) : null,
        });
      });
    });

    req.on('error', (e) => {
      reject(e);
    });

    if (postData) {
      req.write(postData);
    }
    req.end();
  });
};

async function runTests() {
  try {
    console.log('--- TEST 1: Login to get token ---');
    const loginData = JSON.stringify({
      email: 'admin@company.com',
      password: 'Admin@123'
    });

    const loginOptions = {
      hostname: 'localhost',
      port: 3000,
      path: '/api/v1/auth/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(loginData)
      }
    };

    const loginResponse = await makeRequest(loginOptions, loginData);
    console.log('Login Status:', loginResponse.statusCode);
    
    let token = '';
    if (loginResponse.statusCode === 200) {
      token = loginResponse.data.data.token;
      console.log('Token acquired successfully.');
    } else {
      console.error('Failed to get token:', loginResponse.data);
      return;
    }

    console.log('\n--- TEST 2: Dashboard API without token ---');
    const noTokenOptions = {
      hostname: 'localhost',
      port: 3000,
      path: '/api/v1/dashboard/summary',
      method: 'GET'
    };
    const noTokenRes = await makeRequest(noTokenOptions);
    console.log('No Token Status:', noTokenRes.statusCode);
    console.log('No Token Data:', noTokenRes.data);

    console.log('\n--- TEST 3: Dashboard API with invalid token ---');
    const invalidTokenOptions = {
      hostname: 'localhost',
      port: 3000,
      path: '/api/v1/dashboard/summary',
      method: 'GET',
      headers: {
        'Authorization': 'Bearer invalidtoken123'
      }
    };
    const invalidTokenRes = await makeRequest(invalidTokenOptions);
    console.log('Invalid Token Status:', invalidTokenRes.statusCode);
    console.log('Invalid Token Data:', invalidTokenRes.data);

    console.log('\n--- TEST 4: Dashboard API with valid token ---');
    const validTokenOptions = {
      hostname: 'localhost',
      port: 3000,
      path: '/api/v1/dashboard/summary',
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    };
    const validTokenRes = await makeRequest(validTokenOptions);
    console.log('Valid Token Status:', validTokenRes.statusCode);
    console.log('Valid Token Data:', JSON.stringify(validTokenRes.data, null, 2));

  } catch (err) {
    console.error('Test failed with error:', err.message);
  }
}

runTests();
