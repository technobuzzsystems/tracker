const http = require('http');

const BASE = 'http://localhost:3000/api/v1';

function request(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const url = new URL(BASE + path);
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      }
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, data }); }
      });
    });
    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function test() {
  console.log('=== SHIFT API INTEGRATION TEST ===\n');

  // 1. Login as SUPER_ADMIN
  console.log('1. Login as SUPER_ADMIN');
  let res = await request('POST', '/auth/login', { email: 'superadmin@payroll.com', password: 'Admin@123' });
  console.log(`   Status: ${res.status} | Role: ${res.data?.data?.user?.role}`);
  const superToken = res.data?.data?.token;
  if (!superToken) { console.error('   FAILED: Could not get super admin token'); process.exit(1); }

  // 2. Login as COMPANY_ADMIN
  console.log('2. Login as COMPANY_ADMIN');
  res = await request('POST', '/auth/login', { email: 'companyadmin@default.com', password: 'Admin@123' });
  console.log(`   Status: ${res.status} | Role: ${res.data?.data?.user?.role}`);
  const companyToken = res.data?.data?.token;

  // 3. Login as BRANCH_ADMIN
  console.log('3. Login as BRANCH_ADMIN');
  res = await request('POST', '/auth/login', { email: 'branchadmin@default.com', password: 'Admin@123' });
  console.log(`   Status: ${res.status} | Role: ${res.data?.data?.user?.role}`);
  const branchToken = res.data?.data?.token;

  // 4. Login as Employee
  console.log('4. Login as Employee');
  res = await request('POST', '/auth/login', { email: 'james.smith@example.com', password: 'Admin@123' });
  console.log(`   Status: ${res.status} | Role: ${res.data?.data?.user?.role}`);
  const empToken = res.data?.data?.token;

  // 5. GET all shifts as SUPER_ADMIN
  console.log('\n5. GET /shifts (Super Admin)');
  res = await request('GET', '/shifts', null, superToken);
  console.log(`   Status: ${res.status} | Shifts: ${res.data?.data?.shifts?.length || 0}`);
  const shifts = res.data?.data?.shifts || [];
  shifts.forEach(s => console.log(`     - ${s.name}: ${s.startTime} → ${s.endTime} [${s.shiftType}]`));

  // 6. Create a new shift as COMPANY_ADMIN
  console.log('\n6. POST /shifts (Company Admin - Create Custom Shift)');
  res = await request('POST', '/shifts', {
    name: 'Flexible Shift',
    shiftType: 'custom',
    startTime: '10:00',
    endTime: '19:00',
    breakDurationMinutes: 45,
    weeklyOff: ['saturday', 'sunday'],
    graceTimeMinutes: 20,
    overtimeEnabled: true,
    overtimeAfterMinutes: 30,
  }, companyToken);
  console.log(`   Status: ${res.status} | Created: ${res.data?.data?.shift?.name || 'FAILED'}`);
  const newShiftId = res.data?.data?.shift?.id;

  // 7. GET shifts as BRANCH_ADMIN
  console.log('\n7. GET /shifts (Branch Admin)');
  res = await request('GET', '/shifts', null, branchToken);
  console.log(`   Status: ${res.status} | Shifts visible: ${res.data?.data?.shifts?.length || 0}`);

  // 8. Get an employee to assign
  console.log('\n8. GET /employees (Super Admin - to pick an employee)');
  res = await request('GET', '/employees?limit=3&status=active', null, superToken);
  const employees = res.data?.data?.employees || [];
  console.log(`   Status: ${res.status} | Employees: ${employees.length}`);
  employees.forEach(e => console.log(`     - ${e.firstName || e.first_name} ${e.lastName || e.last_name} (${e.id})`));

  // 9. Assign shift to employee
  if (shifts.length > 0 && employees.length > 0) {
    const empId = employees[0].id;
    const shiftId = shifts[0].id;
    console.log(`\n9. POST /shifts/assign (Branch Admin - Assign "${shifts[0].name}" to ${employees[0].firstName || employees[0].first_name})`);
    res = await request('POST', '/shifts/assign', {
      employeeId: empId,
      shiftId: shiftId,
      effectiveFrom: '2026-07-24',
    }, branchToken);
    console.log(`   Status: ${res.status} | Message: ${res.data?.message || JSON.stringify(res.data)}`);

    // 10. Get employee shift assignment
    console.log(`\n10. GET /shifts/assignments/employee/${empId}`);
    res = await request('GET', `/shifts/assignments/employee/${empId}`, null, branchToken);
    console.log(`   Status: ${res.status} | Assignment: ${res.data?.data?.assignment?.shiftName || 'None'}`);

    // 11. Get all assignments
    console.log('\n11. GET /shifts/assignments (Branch Admin)');
    res = await request('GET', '/shifts/assignments', null, branchToken);
    console.log(`   Status: ${res.status} | Total assignments: ${res.data?.data?.assignments?.length || 0}`);
  }

  // 12. ESS - Employee views their shift
  console.log('\n12. GET /ess/my-shift (Employee)');
  res = await request('GET', '/ess/my-shift', null, empToken);
  console.log(`   Status: ${res.status} | My Shift: ${res.data?.data?.shift_name || res.data?.data || 'None'}`);

  // 13. Employee should NOT be able to access /shifts (403)
  console.log('\n13. GET /shifts (Employee - should be FORBIDDEN)');
  res = await request('GET', '/shifts', null, empToken);
  console.log(`   Status: ${res.status} | Expected 403: ${res.status === 403 ? '✅ PASS' : '❌ FAIL'}`);

  // 14. Cleanup - delete the custom shift we created
  if (newShiftId) {
    console.log(`\n14. DELETE /shifts/${newShiftId} (Company Admin - cleanup)`);
    res = await request('DELETE', `/shifts/${newShiftId}`, null, companyToken);
    console.log(`   Status: ${res.status} | ${res.data?.message || 'Done'}`);
  }

  console.log('\n=== ALL TESTS COMPLETE ===');
  process.exit(0);
}

test().catch(err => {
  console.error('Test error:', err);
  process.exit(1);
});
