const http = require('http');

let authToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6ImNjNDJhNDE5LTZiZWYtNDAzZC05ZjZkLWMxNGVlNGUwOTE2MCIsImlhdCI6MTc4MzQ5MjgxMCwiZXhwIjoxNzgzNTc5MjEwfQ.zHjnjvXV5rYCUWY7EGh6WC7Xiev5wZReNsyKt8YwABE';

const attendanceId = 'd2f6572b-666c-4712-98aa-d9993a97c92e';

function makeRequest(method, path, body = null, contentType = 'application/json') {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3000,
      path: path,
      method: method,
      headers: {
        'Authorization': `Bearer ${authToken}`
      }
    };

    if (body) {
      options.headers['Content-Type'] = contentType;
      if (contentType === 'application/json') {
        options.headers['Content-Length'] = Buffer.byteLength(JSON.stringify(body));
      } else {
        options.headers['Content-Length'] = Buffer.byteLength(body);
      }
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
      if (contentType === 'application/json') {
        req.write(JSON.stringify(body));
      } else {
        req.write(body);
      }
    }
    req.end();
  });
}

async function runRegressionTests() {
  console.log('=== REGRESSION TESTS FOR ATTENDANCE API ===\n');

  const tests = [
    { name: 'GET /api/v1/attendance (list)', method: 'GET', path: '/api/v1/attendance' },
    { name: 'GET /api/v1/attendance/summary', method: 'GET', path: '/api/v1/attendance/summary' },
    { name: 'GET /api/v1/attendance/:id (get by ID)', method: 'GET', path: `/api/v1/attendance/${attendanceId}` },
    { name: 'PATCH /api/v1/attendance/:id (update)', method: 'PATCH', path: `/api/v1/attendance/${attendanceId}`, body: { remarks: 'Updated via regression test' } },
    { name: 'GET /api/v1/attendance/import/template', method: 'GET', path: '/api/v1/attendance/import/template' },
    { name: 'GET /api/v1/attendance/import/history', method: 'GET', path: '/api/v1/attendance/import/history' },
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

  // Test DELETE cleanup
  try {
    const result = await makeRequest('DELETE', `/api/v1/attendance/${attendanceId}`);
    console.log(`✓ DELETE /api/v1/attendance/:id (cleanup)`);
    console.log(`  Status: ${result.status}`);
    if (result.status >= 200 && result.status < 300) {
      console.log(`  Result: PASS`);
    } else {
      console.log(`  Result: FAIL`);
    }
  } catch (err) {
    console.log(`✗ DELETE /api/v1/attendance/:id (cleanup)`);
    console.log(`  Error: ${err}`);
  }
  console.log();

  console.log('=== REGRESSION TESTS COMPLETED ===');
  process.exit(0);
}

runRegressionTests();
