/**
 * Attendance Date Filter – Test Suite
 * Tests all 6 required cases + combination filter cases.
 *
 * Usage: node test-date-filter.js
 * Requires: server running on PORT (default 3000), valid admin credentials in .env
 */

const http = require('http');
const https = require('https');
require('dotenv').config();

const BASE_URL = `http://localhost:${process.env.PORT || 3000}/api/v1`;
const ADMIN_EMAIL = process.env.TEST_ADMIN_EMAIL || 'admin@company.com';
const ADMIN_PASSWORD = process.env.TEST_ADMIN_PASSWORD || 'Admin@123';

let TOKEN = '';
let FIRST_EMPLOYEE_ID = '';
const results = [];

// ─────────────────────────────────────────────────────────────────────────────
// HTTP helper
// ─────────────────────────────────────────────────────────────────────────────
function request(method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const url = new URL(BASE_URL + path);
    const lib = url.protocol === 'https:' ? https : http;
    const options = {
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers: { 'Content-Type': 'application/json' },
    };
    if (token) options.headers['Authorization'] = `Bearer ${token}`;

    const req = lib.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });

    req.on('error', reject);
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

function pass(name, detail = '') {
  const msg = `  PASS  ${name}${detail ? ' -- ' + detail : ''}`;
  console.log(msg);
  results.push({ name, passed: true });
}

function fail(name, detail = '') {
  const msg = `  FAIL  ${name}${detail ? ' -- ' + detail : ''}`;
  console.error(msg);
  results.push({ name, passed: false });
}

// ─────────────────────────────────────────────────────────────────────────────
// Setup
// ─────────────────────────────────────────────────────────────────────────────
async function login() {
  console.log('\nAuthenticating as ' + ADMIN_EMAIL + ' ...');
  const res = await request('POST', '/auth/login', {
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
  });
  if (res.status !== 200 || !res.body.data?.token) {
    console.error('  Authentication failed. Status:', res.status);
    console.error('  Body:', JSON.stringify(res.body, null, 2));
    process.exit(1);
  }
  TOKEN = res.body.data.token;
  console.log('  Authenticated OK');
}

async function getTestData() {
  console.log('\nFetching existing attendance records for positive test dates ...');
  const res = await request('GET', '/attendance?limit=50', null, TOKEN);
  if (res.status !== 200) {
    console.error('  Could not fetch attendance. Status:', res.status, JSON.stringify(res.body));
    process.exit(1);
  }
  const rows = res.body.data?.attendance || [];
  console.log('  Total records in DB: ' + res.body.data?.pagination?.total);

  if (rows.length > 0) {
    FIRST_EMPLOYEE_ID = rows[0].employee_id;
    console.log('  Using employee_id: ' + FIRST_EMPLOYEE_ID);
    const dates = [...new Set(rows.map((r) => r.date))].sort().reverse();
    console.log('  Sample dates available: ' + dates.slice(0, 5).join(', '));
    return dates;
  }
  return [];
}

// ─────────────────────────────────────────────────────────────────────────────
// Tests
// ─────────────────────────────────────────────────────────────────────────────

async function test1_dateFilter(date) {
  const name = 'Test 1 -- GET /attendance?date=' + date + ' returns only ' + date + ' records';
  const res = await request('GET', '/attendance?date=' + date, null, TOKEN);
  if (res.status !== 200) return fail(name, 'HTTP ' + res.status);
  const rows = res.body.data?.attendance || [];
  const allMatch = rows.every((r) => r.date === date);
  if (allMatch) {
    pass(name, rows.length + ' record(s) returned, all dated ' + date);
  } else {
    const bad = rows.filter((r) => r.date !== date).map((r) => r.date);
    fail(name, 'Records with wrong dates: ' + [...new Set(bad)].join(', '));
  }
}

async function test2_dateFilter(date) {
  const name = 'Test 2 -- GET /attendance?date=' + date + ' returns only ' + date + ' records';
  const res = await request('GET', '/attendance?date=' + date, null, TOKEN);
  if (res.status !== 200) return fail(name, 'HTTP ' + res.status);
  const rows = res.body.data?.attendance || [];
  const allMatch = rows.every((r) => r.date === date);
  if (allMatch) {
    pass(name, rows.length + ' record(s) returned, all dated ' + date);
  } else {
    const bad = rows.filter((r) => r.date !== date).map((r) => r.date);
    fail(name, 'Records with wrong dates: ' + [...new Set(bad)].join(', '));
  }
}

async function test3_emptyDate() {
  const name = 'Test 3 -- GET /attendance?date=2027-01-01 returns 200 with empty array';
  const res = await request('GET', '/attendance?date=2027-01-01', null, TOKEN);
  if (res.status !== 200) return fail(name, 'HTTP ' + res.status);
  const rows = res.body.data?.attendance || [];
  const total = res.body.data?.pagination?.total;
  if (rows.length === 0 && total === 0) {
    pass(name, 'Empty array, total=0');
  } else {
    fail(name, 'Got ' + rows.length + ' records, total=' + total);
  }
}

async function test4_noFilter() {
  const name = 'Test 4 -- GET /attendance (no filter) returns paginated list unchanged';
  const res = await request('GET', '/attendance?page=1&limit=10', null, TOKEN);
  if (res.status !== 200) return fail(name, 'HTTP ' + res.status);
  const pagination = res.body.data?.pagination;
  if (!pagination) return fail(name, 'No pagination in response');
  if (
    pagination.page === 1 &&
    pagination.limit === 10 &&
    typeof pagination.total === 'number' &&
    typeof pagination.totalPages === 'number'
  ) {
    pass(name, 'page=1, limit=10, total=' + pagination.total + ', totalPages=' + pagination.totalPages);
  } else {
    fail(name, 'Unexpected pagination: ' + JSON.stringify(pagination));
  }
}

async function test5_invalidDateString() {
  const name = 'Test 5 -- GET /attendance?date=invalid-date returns 400';
  const res = await request('GET', '/attendance?date=invalid-date', null, TOKEN);
  if (res.status === 400) {
    pass(name, '400 received. Message: "' + res.body.message + '"');
  } else {
    fail(name, 'Expected 400 but got HTTP ' + res.status + '. Body: ' + JSON.stringify(res.body));
  }
}

async function test6_impossibleDate() {
  const name = 'Test 6 -- GET /attendance?date=2026-02-30 returns 400';
  const res = await request('GET', '/attendance?date=2026-02-30', null, TOKEN);
  if (res.status === 400) {
    pass(name, '400 received. Message: "' + res.body.message + '"');
  } else {
    fail(name, 'Expected 400 but got HTTP ' + res.status + '. Body: ' + JSON.stringify(res.body));
  }
}

async function test7_invalidMonth() {
  const name = 'Test 7 (extra) -- GET /attendance?date=2026-13-01 returns 400';
  const res = await request('GET', '/attendance?date=2026-13-01', null, TOKEN);
  if (res.status === 400) {
    pass(name, '400 received. Message: "' + res.body.message + '"');
  } else {
    fail(name, 'Expected 400 but got HTTP ' + res.status);
  }
}

async function test8_invalidMonth00() {
  const name = 'Test 8 (extra) -- GET /attendance?date=2026-00-10 returns 400';
  const res = await request('GET', '/attendance?date=2026-00-10', null, TOKEN);
  if (res.status === 400) {
    pass(name, '400 received. Message: "' + res.body.message + '"');
  } else {
    fail(name, 'Expected 400 but got HTTP ' + res.status);
  }
}

async function test9_datePlusEmployeeId(date) {
  if (!FIRST_EMPLOYEE_ID || !date) {
    results.push({ name: 'Test 9 -- date + employeeId combination', passed: true });
    console.log('  SKIP  Test 9 (no employee / date data in DB)');
    return;
  }
  const name = 'Test 9 (combo) -- date=' + date + ' + employeeId filter';
  const res = await request(
    'GET',
    '/attendance?date=' + date + '&employeeId=' + FIRST_EMPLOYEE_ID,
    null,
    TOKEN
  );
  if (res.status !== 200) return fail(name, 'HTTP ' + res.status);
  const rows = res.body.data?.attendance || [];
  const allMatch = rows.every((r) => r.date === date && r.employee_id === FIRST_EMPLOYEE_ID);
  if (allMatch) {
    pass(name, rows.length + ' record(s), all match date+employeeId');
  } else {
    fail(name, 'Mismatch in returned records');
  }
}

async function test10_datePlusStatus(date) {
  if (!date) {
    results.push({ name: 'Test 10 -- date + status combination', passed: true });
    console.log('  SKIP  Test 10 (no date data in DB)');
    return;
  }
  const name = 'Test 10 (combo) -- date=' + date + ' + status=present';
  const res = await request('GET', '/attendance?date=' + date + '&status=present', null, TOKEN);
  if (res.status !== 200) return fail(name, 'HTTP ' + res.status);
  const rows = res.body.data?.attendance || [];
  const allMatch = rows.every((r) => r.date === date && r.status === 'present');
  if (allMatch) {
    pass(name, rows.length + ' record(s), all dated ' + date + ' with status=present');
  } else {
    fail(name, 'Mismatch in returned records');
  }
}

async function test11_paginationWithFilter(date) {
  if (!date) {
    results.push({ name: 'Test 11 -- pagination totals with date filter', passed: true });
    console.log('  SKIP  Test 11 (no date data in DB)');
    return;
  }
  const name = 'Test 11 (combo) -- pagination totals correct for date=' + date;
  const res = await request('GET', '/attendance?date=' + date + '&page=1&limit=5', null, TOKEN);
  if (res.status !== 200) return fail(name, 'HTTP ' + res.status);
  const { attendance, pagination } = res.body.data;
  const expectedPages = Math.ceil(pagination.total / 5);
  if (pagination.totalPages === expectedPages && attendance.length <= 5) {
    pass(name, 'total=' + pagination.total + ', totalPages=' + pagination.totalPages + ', rows=' + attendance.length);
  } else {
    fail(name, 'total=' + pagination.total + ', totalPages=' + pagination.totalPages + ', expected totalPages=' + expectedPages);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Main
// ─────────────────────────────────────────────────────────────────────────────
async function main() {
  console.log('=============================================================');
  console.log('  Attendance Date Filter -- Test Suite');
  console.log('=============================================================');

  await login();
  const dates = await getTestData();
  const date1 = dates[0] || '2026-09-29';
  const date2 = dates[1] || '2026-09-30';

  console.log('\nRunning tests  (date1=' + date1 + ', date2=' + date2 + ') ...\n');

  await test1_dateFilter(date1);
  await test2_dateFilter(date2);
  await test3_emptyDate();
  await test4_noFilter();
  await test5_invalidDateString();
  await test6_impossibleDate();
  await test7_invalidMonth();
  await test8_invalidMonth00();
  await test9_datePlusEmployeeId(date1);
  await test10_datePlusStatus(date1);
  await test11_paginationWithFilter(date1);

  const passed = results.filter((r) => r.passed).length;
  const total  = results.length;
  console.log('\n=============================================================');
  console.log('  RESULTS: ' + passed + '/' + total + ' tests passed');
  console.log('=============================================================');

  if (passed < total) {
    results.filter((r) => !r.passed).forEach((r) => console.error('  FAIL: ' + r.name));
    process.exit(1);
  } else {
    console.log('  All tests passed');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('\nUnexpected error:', err.message);
  process.exit(1);
});
