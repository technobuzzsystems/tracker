const http = require('http');

// Test credentials - need valid admin/HR credentials
const loginData = JSON.stringify({
  email: 'admin@company.com',
  password: 'Admin@123'
});

let authToken = '';

// Login first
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
    console.log('Body:', data);
    
    if (res.statusCode === 200) {
      const response = JSON.parse(data);
      authToken = response.data.token;
      console.log('Token obtained:', authToken.substring(0, 20) + '...');
      
      // Now test attendance endpoints
      testGetAttendance();
    } else {
      console.log('Login failed, cannot proceed with attendance tests');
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

let testEmployeeId = null;

function testGetAttendance() {
  // First get an employee ID to use for the POST test
  const getEmpOptions = {
    hostname: 'localhost', port: 3000, path: '/api/v1/employees?limit=1', method: 'GET',
    headers: { 'Authorization': `Bearer ${authToken}` }
  };
  const empReq = http.request(getEmpOptions, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      const parsed = JSON.parse(data);
      if (parsed.data && parsed.data.employees && parsed.data.employees.length > 0) {
        testEmployeeId = parsed.data.employees[0].id;
      } else {
        console.error('No employees found to test attendance against!');
        process.exit(1);
      }
      
      // Now fetch attendance
      const attOptions = {
        hostname: 'localhost', port: 3000, path: '/api/v1/attendance', method: 'GET',
        headers: { 'Authorization': `Bearer ${authToken}` }
      };
      const req = http.request(attOptions, (res) => {
        let attData = '';
        res.on('data', chunk => attData += chunk);
        res.on('end', () => {
          console.log('\n=== GET /api/v1/attendance ===');
          console.log('Status:', res.statusCode);
          testPostAttendance();
        });
      });
      req.end();
    });
  });
  empReq.end();
}

function testPostAttendance() {
  const postData = JSON.stringify({
    employeeId: testEmployeeId,
    date: "2026-07-08",
    status: "present",
    checkIn: "09:00",
    checkOut: "17:00",
    remarks: "On time"
  });

  const options = {
    hostname: 'localhost',
    port: 3000,
    path: '/api/v1/attendance',
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${authToken}`,
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(postData)
    }
  };

  const req = http.request(options, (res) => {
    let data = '';
    res.on('data', (chunk) => { data += chunk; });
    res.on('end', () => {
      console.log('\n=== POST /api/v1/attendance ===');
      console.log('Status:', res.statusCode);
      console.log('Body:', data);
      
      testGetSummary();
    });
  });

  req.on('error', (err) => {
    console.error('POST attendance error:', err.message);
    process.exit(1);
  });

  req.write(postData);
  req.end();
}

function testGetSummary() {
  const options = {
    hostname: 'localhost',
    port: 3000,
    path: '/api/v1/attendance/summary',
    method: 'GET',
    headers: {
      'Authorization': `Bearer ${authToken}`
    }
  };

  const req = http.request(options, (res) => {
    let data = '';
    res.on('data', (chunk) => { data += chunk; });
    res.on('end', () => {
      console.log('\n=== GET /api/v1/attendance/summary ===');
      console.log('Status:', res.statusCode);
      console.log('Body:', data);
      
      console.log('\n=== ALL TESTS COMPLETED ===');
      process.exit(0);
    });
  });

  req.on('error', (err) => {
    console.error('GET summary error:', err.message);
    process.exit(1);
  });

  req.end();
}
