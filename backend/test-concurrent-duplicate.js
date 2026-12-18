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
      testConcurrentDuplicate();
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

async function testConcurrentDuplicate() {
  console.log('=== CONCURRENT DUPLICATE PREVENTION TEST ===\n');

  try {
    const payMonth = 9;
    const payYear = 2026;
    const numRequests = 5;

    console.log(`Sending ${numRequests} concurrent POST requests for payMonth=${payMonth}, payYear=${payYear}\n`);

    const requests = [];
    for (let i = 0; i < numRequests; i++) {
      requests.push(makeRequest('POST', '/api/v1/payroll/runs', {
        payMonth,
        payYear
      }));
    }

    const results = await Promise.all(requests);

    let successCount = 0;
    let conflictCount = 0;
    let otherCount = 0;
    let successId = null;

    results.forEach((result, index) => {
      console.log(`Request ${index + 1}: Status ${result.status}`);
      if (result.status === 201) {
        successCount++;
        const response = JSON.parse(result.body);
        successId = response.data.id;
        console.log('  ✓ Created with ID:', successId);
      } else if (result.status === 409) {
        conflictCount++;
        console.log('  ✓ Conflict prevented');
      } else {
        otherCount++;
        console.log('  ✗ Unexpected status:', result.status);
      }
    });

    console.log();
    console.log('=== RESULTS ===');
    console.log('Total requests:', numRequests);
    console.log('Successful (201):', successCount);
    console.log('Conflicts (409):', conflictCount);
    console.log('Other:', otherCount);
    console.log();

    if (successCount === 1 && conflictCount === numRequests - 1 && otherCount === 0) {
      console.log('✓ PASS - Exactly one request succeeded, all others received 409');
      
      // Verify only one active database row exists
      const db = require('./src/config/database');
      const { rows } = await db.query(
        'SELECT COUNT(*) as count FROM payroll_runs WHERE pay_year = $1 AND pay_month = $2 AND deleted_at IS NULL',
        [payYear, payMonth]
      );
      const dbCount = parseInt(rows[0].count, 10);
      console.log(`Database row count: ${dbCount}`);
      
      if (dbCount === 1) {
        console.log('✓ PASS - Exactly one active database row exists');
        
        // Clean up
        await db.query('DELETE FROM payroll_runs WHERE id = $1', [successId]);
        console.log('Cleaned up test data');
        
        console.log();
        console.log('=== CONCURRENT DUPLICATE TEST PASSED ===');
        process.exit(0);
      } else {
        console.log('✗ FAIL - Expected 1 database row, got:', dbCount);
        process.exit(1);
      }
    } else {
      console.log('✗ FAIL - Expected 1 success and 4 conflicts');
      process.exit(1);
    }
  } catch (error) {
    console.error('Test suite error:', error);
    process.exit(1);
  }
}
