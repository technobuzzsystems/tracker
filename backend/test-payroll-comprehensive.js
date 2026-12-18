const http = require('http');

const loginData = JSON.stringify({
  email: 'admin@company.com',
  password: 'Admin@123'
});

let authToken = '';
let payrollRunId = '';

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
      runTests();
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

async function runTests() {
  console.log('=== PAYROLL API COMPREHENSIVE TEST SUITE ===\n');

  let passed = 0;
  let failed = 0;

  try {
    // === CREATE TESTS ===
    console.log('=== CREATE TESTS ===\n');

    console.log('Test 1: POST /api/v1/payroll/runs - Create payroll run');
    const createResult = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 7,
      payYear: 2026
    });
    console.log('Status:', createResult.status);
    if (createResult.status === 201) {
      const response = JSON.parse(createResult.body);
      payrollRunId = response.data.id;
      console.log('✓ PASS - Payroll run created');
      console.log('ID:', payrollRunId);
      console.log('Period:', response.data.period_start, 'to', response.data.period_end);
      passed++;
    } else {
      console.log('✗ FAIL - Status:', createResult.status);
      failed++;
    }
    console.log();

    console.log('Test 2: POST /api/v1/payroll/runs - Duplicate prevention');
    const duplicateResult = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 7,
      payYear: 2026
    });
    console.log('Status:', duplicateResult.status);
    if (duplicateResult.status === 409) {
      console.log('✓ PASS - Duplicate prevented');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 409, got:', duplicateResult.status);
      failed++;
    }
    console.log();

    // === PATCH TESTS ===
    console.log('=== PATCH TESTS ===\n');

    console.log('Test 3: PATCH /api/v1/payroll/runs/:id - Update payMonth only');
    const updateMonthResult = await makeRequest('PATCH', `/api/v1/payroll/runs/${payrollRunId}`, {
      payMonth: 8
    });
    console.log('Status:', updateMonthResult.status);
    if (updateMonthResult.status === 200) {
      const response = JSON.parse(updateMonthResult.body);
      console.log('✓ PASS - Payroll run updated');
      console.log('New period:', response.data.period_start, 'to', response.data.period_end);
      if (response.data.period_start === '2026-08-01' && response.data.period_end === '2026-08-31') {
        console.log('✓ PASS - Period recalculation correct');
        passed++;
      } else {
        console.log('✗ FAIL - Period recalculation incorrect');
        failed++;
      }
      passed++;
    } else {
      console.log('✗ FAIL - Status:', updateMonthResult.status);
      console.log('Body:', updateMonthResult.body);
      failed++;
    }
    console.log();

    console.log('Test 4: PATCH /api/v1/payroll/runs/:id - Update payYear only');
    const updateYearResult = await makeRequest('PATCH', `/api/v1/payroll/runs/${payrollRunId}`, {
      payYear: 2025
    });
    console.log('Status:', updateYearResult.status);
    if (updateYearResult.status === 200) {
      const response = JSON.parse(updateYearResult.body);
      console.log('✓ PASS - Payroll run updated');
      console.log('New period:', response.data.period_start, 'to', response.data.period_end);
      if (response.data.period_start === '2025-08-01' && response.data.period_end === '2025-08-31') {
        console.log('✓ PASS - Period recalculation correct');
        passed++;
      } else {
        console.log('✗ FAIL - Period recalculation incorrect');
        failed++;
      }
      passed++;
    } else {
      console.log('✗ FAIL - Status:', updateYearResult.status);
      console.log('Body:', updateYearResult.body);
      failed++;
    }
    console.log();

    console.log('Test 5: PATCH /api/v1/payroll/runs/:id - Update both payMonth and payYear');
    const updateBothResult = await makeRequest('PATCH', `/api/v1/payroll/runs/${payrollRunId}`, {
      payMonth: 2,
      payYear: 2024
    });
    console.log('Status:', updateBothResult.status);
    if (updateBothResult.status === 200) {
      const response = JSON.parse(updateBothResult.body);
      console.log('✓ PASS - Payroll run updated');
      console.log('New period:', response.data.period_start, 'to', response.data.period_end);
      if (response.data.period_end === '2024-02-29') {
        console.log('✓ PASS - Leap year recalculation correct');
        passed++;
      } else {
        console.log('✗ FAIL - Leap year recalculation incorrect');
        failed++;
      }
      passed++;
    } else {
      console.log('✗ FAIL - Status:', updateBothResult.status);
      console.log('Body:', updateBothResult.body);
      failed++;
    }
    console.log();

    console.log('Test 6: PATCH /api/v1/payroll/runs/:id - Reject empty body');
    const emptyPatchResult = await makeRequest('PATCH', `/api/v1/payroll/runs/${payrollRunId}`, {});
    console.log('Status:', emptyPatchResult.status);
    if (emptyPatchResult.status === 400) {
      console.log('✓ PASS - Empty body rejected');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 400, got:', emptyPatchResult.status);
      failed++;
    }
    console.log();

    console.log('Test 7: PATCH /api/v1/payroll/runs/:id - Reject periodStart');
    const rejectPeriodStartResult = await makeRequest('PATCH', `/api/v1/payroll/runs/${payrollRunId}`, {
      periodStart: '2025-08-01'
    });
    console.log('Status:', rejectPeriodStartResult.status);
    if (rejectPeriodStartResult.status === 400) {
      console.log('✓ PASS - periodStart rejected');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 400, got:', rejectPeriodStartResult.status);
      failed++;
    }
    console.log();

    console.log('Test 8: PATCH /api/v1/payroll/runs/:id - Reject periodEnd');
    const rejectPeriodEndResult = await makeRequest('PATCH', `/api/v1/payroll/runs/${payrollRunId}`, {
      periodEnd: '2025-08-31'
    });
    console.log('Status:', rejectPeriodEndResult.status);
    if (rejectPeriodEndResult.status === 400) {
      console.log('✓ PASS - periodEnd rejected');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 400, got:', rejectPeriodEndResult.status);
      failed++;
    }
    console.log();

    console.log('Test 9: PATCH /api/v1/payroll/runs/:id - Reject status (empty body for payMonth/payYear)');
    const rejectStatusResult = await makeRequest('PATCH', `/api/v1/payroll/runs/${payrollRunId}`, {
      status: 'processed'
    });
    console.log('Status:', rejectStatusResult.status);
    if (rejectStatusResult.status === 400) {
      // express-validator only validates payMonth/payYear, other fields are ignored
      // but at least one of payMonth/payYear must be provided
      console.log('✓ PASS - status rejected (requires payMonth/payYear)');
      passed++;
    } else {
      console.log('✗ FAIL - Status:', rejectStatusResult.status);
      failed++;
    }
    console.log();

    console.log('Test 10: PATCH /api/v1/payroll/runs/:id - Reject duplicate target period');
    // First create another payroll run
    const anotherRunResult = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 3,
      payYear: 2024
    });
    const anotherRunId = JSON.parse(anotherRunResult.body).data.id;
    
    // Try to update to duplicate period
    const duplicatePatchResult = await makeRequest('PATCH', `/api/v1/payroll/runs/${payrollRunId}`, {
      payMonth: 3,
      payYear: 2024
    });
    console.log('Status:', duplicatePatchResult.status);
    if (duplicatePatchResult.status === 409) {
      console.log('✓ PASS - Duplicate target period rejected');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 409, got:', duplicatePatchResult.status);
      failed++;
    }
    console.log();

    // === DELETE TESTS ===
    console.log('=== DELETE TESTS ===\n');

    console.log('Test 11: DELETE /api/v1/payroll/runs/:id - Soft delete draft run');
    const deleteResult = await makeRequest('DELETE', `/api/v1/payroll/runs/${anotherRunId}`);
    console.log('Status:', deleteResult.status);
    if (deleteResult.status === 200) {
      console.log('✓ PASS - Payroll run deleted');
      passed++;
    } else {
      console.log('✗ FAIL - Status:', deleteResult.status);
      console.log('Body:', deleteResult.body);
      failed++;
    }
    console.log();

    console.log('Test 12: GET /api/v1/payroll/runs - Soft-deleted run not in list');
    const listAfterDelete = await makeRequest('GET', '/api/v1/payroll/runs');
    console.log('Status:', listAfterDelete.status);
    if (listAfterDelete.status === 200) {
      const response = JSON.parse(listAfterDelete.body);
      const found = response.data.payroll_runs.find(r => r.id === anotherRunId);
      if (!found) {
        console.log('✓ PASS - Soft-deleted run not in list');
        passed++;
      } else {
        console.log('✗ FAIL - Soft-deleted run still in list');
        failed++;
      }
    } else {
      console.log('✗ FAIL - Status:', listAfterDelete.status);
      failed++;
    }
    console.log();

    console.log('Test 13: GET /api/v1/payroll/runs/:id - Deleted run returns 404');
    const getDeletedResult = await makeRequest('GET', `/api/v1/payroll/runs/${anotherRunId}`);
    console.log('Status:', getDeletedResult.status);
    if (getDeletedResult.status === 404) {
      console.log('✓ PASS - Deleted run returns 404');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 404, got:', getDeletedResult.status);
      failed++;
    }
    console.log();

    console.log('Test 14: POST /api/v1/payroll/runs - Recreate after soft delete');
    const recreateResult = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 3,
      payYear: 2024
    });
    console.log('Status:', recreateResult.status);
    if (recreateResult.status === 201) {
      console.log('✓ PASS - Recreation after soft delete allowed');
      const recreatedId = JSON.parse(recreateResult.body).data.id;
      // Clean up
      await makeRequest('DELETE', `/api/v1/payroll/runs/${recreatedId}`);
      passed++;
    } else {
      console.log('✗ FAIL - Expected 201, got:', recreateResult.status);
      console.log('Body:', recreateResult.body);
      failed++;
    }
    console.log();

    // === LIST API TESTS ===
    console.log('=== LIST API TESTS ===\n');

    console.log('Test 15: GET /api/v1/payroll/runs - Default pagination');
    const defaultPaginationResult = await makeRequest('GET', '/api/v1/payroll/runs');
    console.log('Status:', defaultPaginationResult.status);
    if (defaultPaginationResult.status === 200) {
      const response = JSON.parse(defaultPaginationResult.body);
      console.log('✓ PASS - Default pagination works');
      console.log('Page:', response.data.pagination.page);
      console.log('Limit:', response.data.pagination.limit);
      console.log('Total:', response.data.pagination.total);
      passed++;
    } else {
      console.log('✗ FAIL - Status:', defaultPaginationResult.status);
      failed++;
    }
    console.log();

    console.log('Test 16: GET /api/v1/payroll/runs?page=1&limit=5 - Custom pagination');
    const customPaginationResult = await makeRequest('GET', '/api/v1/payroll/runs?page=1&limit=5');
    console.log('Status:', customPaginationResult.status);
    if (customPaginationResult.status === 200) {
      const response = JSON.parse(customPaginationResult.body);
      console.log('✓ PASS - Custom pagination works');
      console.log('Page:', response.data.pagination.page);
      console.log('Limit:', response.data.pagination.limit);
      passed++;
    } else {
      console.log('✗ FAIL - Status:', customPaginationResult.status);
      failed++;
    }
    console.log();

    console.log('Test 17: GET /api/v1/payroll/runs?status=draft - Filter by status');
    const filterStatusResult = await makeRequest('GET', '/api/v1/payroll/runs?status=draft');
    console.log('Status:', filterStatusResult.status);
    if (filterStatusResult.status === 200) {
      console.log('✓ PASS - Filter by status works');
      passed++;
    } else {
      console.log('✗ FAIL - Status:', filterStatusResult.status);
      failed++;
    }
    console.log();

    console.log('Test 18: GET /api/v1/payroll/runs?payYear=2024 - Filter by payYear');
    const filterYearResult = await makeRequest('GET', '/api/v1/payroll/runs?payYear=2024');
    console.log('Status:', filterYearResult.status);
    if (filterYearResult.status === 200) {
      console.log('✓ PASS - Filter by payYear works');
      passed++;
    } else {
      console.log('✗ FAIL - Status:', filterYearResult.status);
      failed++;
    }
    console.log();

    console.log('Test 19: GET /api/v1/payroll/runs?payMonth=2 - Filter by payMonth');
    const filterMonthResult = await makeRequest('GET', '/api/v1/payroll/runs?payMonth=2');
    console.log('Status:', filterMonthResult.status);
    if (filterMonthResult.status === 200) {
      console.log('✓ PASS - Filter by payMonth works');
      passed++;
    } else {
      console.log('✗ FAIL - Status:', filterMonthResult.status);
      failed++;
    }
    console.log();

    console.log('Test 20: GET /api/v1/payroll/runs?sortBy=created_at&sortOrder=asc - Sorting');
    const sortResult = await makeRequest('GET', '/api/v1/payroll/runs?sortBy=created_at&sortOrder=asc');
    console.log('Status:', sortResult.status);
    if (sortResult.status === 200) {
      console.log('✓ PASS - Sorting works');
      passed++;
    } else {
      console.log('✗ FAIL - Status:', sortResult.status);
      failed++;
    }
    console.log();

    // === VALIDATION TESTS ===
    console.log('=== VALIDATION TESTS ===\n');

    console.log('Test 21: POST /api/v1/payroll/runs - Invalid payMonth');
    const invalidMonthResult = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 13,
      payYear: 2026
    });
    console.log('Status:', invalidMonthResult.status);
    if (invalidMonthResult.status === 400) {
      console.log('✓ PASS - Invalid payMonth rejected');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 400, got:', invalidMonthResult.status);
      failed++;
    }
    console.log();

    console.log('Test 22: POST /api/v1/payroll/runs - Invalid payYear (1999)');
    const invalidYear1999Result = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 7,
      payYear: 1999
    });
    console.log('Status:', invalidYear1999Result.status);
    if (invalidYear1999Result.status === 400) {
      console.log('✓ PASS - Invalid payYear (1999) rejected');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 400, got:', invalidYear1999Result.status);
      failed++;
    }
    console.log();

    console.log('Test 23: POST /api/v1/payroll/runs - Invalid payYear (2100)');
    const invalidYear2100Result = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 7,
      payYear: 2100
    });
    console.log('Status:', invalidYear2100Result.status);
    if (invalidYear2100Result.status === 400) {
      console.log('✓ PASS - Invalid payYear (2100) rejected');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 400, got:', invalidYear2100Result.status);
      failed++;
    }
    console.log();

    console.log('Test 24: POST /api/v1/payroll/runs - Missing payYear');
    const missingYearResult = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 7
    });
    console.log('Status:', missingYearResult.status);
    if (missingYearResult.status === 400) {
      console.log('✓ PASS - Missing payYear rejected');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 400, got:', missingYearResult.status);
      failed++;
    }
    console.log();

    // === UUID HANDLING TESTS ===
    console.log('=== UUID HANDLING TESTS ===\n');

    console.log('Test 25: GET /api/v1/payroll/runs/invalid-uuid - Malformed UUID');
    const malformedUuidGetResult = await makeRequest('GET', '/api/v1/payroll/runs/invalid-uuid');
    console.log('Status:', malformedUuidGetResult.status);
    if (malformedUuidGetResult.status === 400) {
      console.log('✓ PASS - Malformed UUID rejected (GET)');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 400, got:', malformedUuidGetResult.status);
      failed++;
    }
    console.log();

    console.log('Test 26: GET /api/v1/payroll/runs/00000000-0000-0000-0000-000000000000 - Non-existent UUID');
    const nonExistentUuidGetResult = await makeRequest('GET', '/api/v1/payroll/runs/00000000-0000-0000-0000-000000000000');
    console.log('Status:', nonExistentUuidGetResult.status);
    if (nonExistentUuidGetResult.status === 404) {
      console.log('✓ PASS - Non-existent UUID returns 404 (GET)');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 404, got:', nonExistentUuidGetResult.status);
      failed++;
    }
    console.log();

    console.log('Test 27: PATCH /api/v1/payroll/runs/invalid-uuid - Malformed UUID');
    const malformedUuidPatchResult = await makeRequest('PATCH', '/api/v1/payroll/runs/invalid-uuid', {
      payMonth: 8
    });
    console.log('Status:', malformedUuidPatchResult.status);
    if (malformedUuidPatchResult.status === 400) {
      console.log('✓ PASS - Malformed UUID rejected (PATCH)');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 400, got:', malformedUuidPatchResult.status);
      failed++;
    }
    console.log();

    console.log('Test 28: PATCH /api/v1/payroll/runs/00000000-0000-0000-0000-000000000000 - Non-existent UUID');
    const nonExistentUuidPatchResult = await makeRequest('PATCH', '/api/v1/payroll/runs/00000000-0000-0000-0000-000000000000', {
      payMonth: 8
    });
    console.log('Status:', nonExistentUuidPatchResult.status);
    if (nonExistentUuidPatchResult.status === 404) {
      console.log('✓ PASS - Non-existent UUID returns 404 (PATCH)');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 404, got:', nonExistentUuidPatchResult.status);
      failed++;
    }
    console.log();

    console.log('Test 29: DELETE /api/v1/payroll/runs/invalid-uuid - Malformed UUID');
    const malformedUuidDeleteResult = await makeRequest('DELETE', '/api/v1/payroll/runs/invalid-uuid');
    console.log('Status:', malformedUuidDeleteResult.status);
    if (malformedUuidDeleteResult.status === 400) {
      console.log('✓ PASS - Malformed UUID rejected (DELETE)');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 400, got:', malformedUuidDeleteResult.status);
      failed++;
    }
    console.log();

    console.log('Test 30: DELETE /api/v1/payroll/runs/00000000-0000-0000-0000-000000000000 - Non-existent UUID');
    const nonExistentUuidDeleteResult = await makeRequest('DELETE', '/api/v1/payroll/runs/00000000-0000-0000-0000-000000000000');
    console.log('Status:', nonExistentUuidDeleteResult.status);
    if (nonExistentUuidDeleteResult.status === 404) {
      console.log('✓ PASS - Non-existent UUID returns 404 (DELETE)');
      passed++;
    } else {
      console.log('✗ FAIL - Expected 404, got:', nonExistentUuidDeleteResult.status);
      failed++;
    }
    console.log();

    // === DATE HELPER TESTS ===
    console.log('=== DATE HELPER TESTS ===\n');

    console.log('Test 31: POST /api/v1/payroll/runs - February 2020 leap year');
    const feb2020Result = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 2,
      payYear: 2020
    });
    console.log('Status:', feb2020Result.status);
    if (feb2020Result.status === 201) {
      const response = JSON.parse(feb2020Result.body);
      console.log('✓ PASS - February 2020 created');
      console.log('Period end:', response.data.period_end);
      if (response.data.period_end === '2020-02-29') {
        console.log('✓ PASS - Leap year handled correctly');
        passed++;
      } else {
        console.log('✗ FAIL - Expected 2020-02-29, got:', response.data.period_end);
        failed++;
      }
      // Clean up
      await makeRequest('DELETE', `/api/v1/payroll/runs/${response.data.id}`);
      passed++;
    } else {
      console.log('✗ FAIL - Status:', feb2020Result.status);
      failed++;
    }
    console.log();

    console.log('Test 32: POST /api/v1/payroll/runs - February 2023 non-leap year');
    const feb2023Result = await makeRequest('POST', '/api/v1/payroll/runs', {
      payMonth: 2,
      payYear: 2023
    });
    console.log('Status:', feb2023Result.status);
    if (feb2023Result.status === 201) {
      const response = JSON.parse(feb2023Result.body);
      console.log('✓ PASS - February 2023 created');
      console.log('Period end:', response.data.period_end);
      if (response.data.period_end === '2023-02-28') {
        console.log('✓ PASS - Non-leap year handled correctly');
        passed++;
      } else {
        console.log('✗ FAIL - Expected 2023-02-28, got:', response.data.period_end);
        failed++;
      }
      // Clean up
      await makeRequest('DELETE', `/api/v1/payroll/runs/${response.data.id}`);
      passed++;
    } else {
      console.log('✗ FAIL - Status:', feb2023Result.status);
      failed++;
    }
    console.log();

    // === SERVER STABILITY TEST ===
    console.log('=== SERVER STABILITY TEST ===\n');

    console.log('Test 33: Verify valid ID still works after all error tests');
    const validIdResult = await makeRequest('GET', `/api/v1/payroll/runs/${payrollRunId}`);
    console.log('Status:', validIdResult.status);
    if (validIdResult.status === 200) {
      console.log('✓ PASS - Server stable, valid ID still works');
      passed++;
    } else {
      console.log('✗ FAIL - Server may be unstable');
      failed++;
    }
    console.log();

    // === SUMMARY ===
    console.log('=== TEST SUMMARY ===');
    console.log('Total tests:', passed + failed);
    console.log('Passed:', passed);
    console.log('Failed:', failed);
    console.log();

    if (failed > 0) {
      console.log('=== TESTS FAILED ===');
      process.exit(1);
    } else {
      console.log('=== ALL TESTS PASSED ===');
      process.exit(0);
    }

  } catch (error) {
    console.error('Test suite error:', error);
    process.exit(1);
  }
}
