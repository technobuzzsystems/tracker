const http = require('http');

const loginData = JSON.stringify({
  email: 'admin@company.com',
  password: 'Admin@123'
});

let authToken = '';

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

const loginReq = http.request(loginOptions, (res) => {
  let data = '';
  res.on('data', (chunk) => { data += chunk; });
  res.on('end', () => {
    console.log('=== LOGIN RESPONSE ===');
    console.log('Status:', res.statusCode);
    if (res.statusCode === 200) {
      const response = JSON.parse(data);
      authToken = response.data.token;
      console.log('Token obtained');
      console.log();
      testInvalidPayYear();
    } else {
      console.log('Body:', data);
      process.exit(1);
    }
  });
});

loginReq.on('error', (err) => {
  console.error('Login error:', err.message);
  process.exit(1);
});

loginReq.write(loginData);
loginReq.end();

function makeRequest(method, path, body = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: method,
      headers: {
        'Authorization': `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      }
    };

    if (body) {
      options.headers['Content-Length'] = Buffer.byteLength(JSON.stringify(body));
    }

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        resolve({ status: res.statusCode, body: data });
      });
    });

    req.on('error', (err) => {
      reject(err.message);
    });

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

async function testInvalidPayYear() {
  console.log('=== TEST 1: INVALID PAY YEAR ===\n');

  try {
    console.log('Test 1a: payYear = 1999');
    const result1 = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 7,
      payYear: 1999
    });
    console.log('Status:', result1.status);
    console.log('Body:', result1.body);
    console.log();

    console.log('Test 1b: payYear = 2100');
    const result2 = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 7,
      payYear: 2100
    });
    console.log('Status:', result2.status);
    console.log('Body:', result2.body);
    console.log();

    console.log('Test 1c: payYear = "abc"');
    const result3 = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 7,
      payYear: "abc"
    });
    console.log('Status:', result3.status);
    console.log('Body:', result3.body);
    console.log();

    console.log('Test 1d: payYear missing');
    const result4 = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 7
    });
    console.log('Status:', result4.status);
    console.log('Body:', result4.body);
    console.log();

    testUUIDHandling();
  } catch (error) {
    console.error('Test suite error:', error);
    process.exit(1);
  }
}

async function testUUIDHandling() {
  console.log('=== TEST 2: UUID HANDLING ===\n');

  try {
    // First create a valid payroll run to have a valid ID
    const createResult = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 7,
      payYear: 2026
    });
    const validId = JSON.parse(createResult.body).data.id;
    console.log('Created valid payroll run with ID:', validId);
    console.log();

    console.log('Test 2a: GET with malformed UUID');
    const result1 = await makeRequest('GET', '/api/v1/payroll/runs/invalid-uuid');
    console.log('Status:', result1.status);
    console.log('Body:', result1.body);
    console.log();

    console.log('Test 2b: GET with valid but non-existent UUID');
    const result2 = await makeRequest('GET', '/api/v1/payroll/runs/00000000-0000-0000-0000-000000000000');
    console.log('Status:', result2.status);
    console.log('Body:', result2.body);
    console.log();

    console.log('Test 2c: PATCH with malformed UUID');
    const result3 = await makeRequest('PATCH', '/api/v1/payroll/runs/invalid-uuid', {
      payMonth: 8
    });
    console.log('Status:', result3.status);
    console.log('Body:', result3.body);
    console.log();

    console.log('Test 2d: PATCH with valid but non-existent UUID');
    const result4 = await makeRequest('PATCH', '/api/v1/payroll/runs/00000000-0000-0000-0000-000000000000', {
      payMonth: 8
    });
    console.log('Status:', result4.status);
    console.log('Body:', result4.body);
    console.log();

    console.log('Test 2e: DELETE with malformed UUID');
    const result5 = await makeRequest('DELETE', '/api/v1/payroll/runs/invalid-uuid');
    console.log('Status:', result5.status);
    console.log('Body:', result5.body);
    console.log();

    console.log('Test 2f: DELETE with valid but non-existent UUID');
    const result6 = await makeRequest('DELETE', '/api/v1/payroll/runs/00000000-0000-0000-0000-000000000000');
    console.log('Status:', result6.status);
    console.log('Body:', result6.body);
    console.log();

    console.log('Test 2g: Verify valid ID still works after errors');
    const result7 = await makeRequest('GET', `/api/v1/payroll/runs/${validId}`);
    console.log('Status:', result7.status);
    console.log('Body:', result7.body);
    console.log();

    console.log('=== ALL CRASH REPRODUCTION TESTS COMPLETED ===');
    process.exit(0);
  } catch (error) {
    console.error('Test suite error:', error);
    process.exit(1);
  }
}
