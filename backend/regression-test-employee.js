const http = require('http');

let authToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6ImNjNDJhNDE5LTZiZWYtNDAzZC05ZjZkLWMxNGVlNGUwOTE2MCIsImlhdCI6MTc4MzQ5MjgxMCwiZXhwIjoxNzgzNTc5MjEwfQ.zHjnjvXV5rYCUWY7EGh6WC7Xiev5wZReNsyKt8YwABE';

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

async function runRegressionTests() {
  console.log('=== REGRESSION TESTS FOR EMPLOYEE API ===\n');

  const tests = [
    { name: 'GET /api/v1/employees (list)', method: 'GET', path: '/api/v1/employees' },
    { name: 'GET /api/v1/employees/summary', method: 'GET', path: '/api/v1/employees/summary' },
    { name: 'GET /api/v1/employees/search', method: 'GET', path: '/api/v1/employees/search?name=john' },
  ];

  for (const test of tests) {
    try {
      const result = await makeRequest(test.method, test.path, test.body);
      console.log(`✓ ${test.name}`);
      console.log(`  Status: ${result.status}`);
      if (result.status >= 200 && result.status < 300) {
        console.log(`  Result: PASS`);
      } else {
        console.log(`  Result: FAIL`);
        console.log(`  Body: ${result.body.substring(0, 200)}...`);
      }
    } catch (err) {
      console.log(`✗ ${test.name}`);
      console.log(`  Error: ${err}`);
    }
    console.log();
  }

  console.log('=== REGRESSION TESTS COMPLETED ===');
  process.exit(0);
}

runRegressionTests();
