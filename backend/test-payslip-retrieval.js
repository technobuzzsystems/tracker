/**
 * Comprehensive test suite for Task 3 — Payslip Retrieval APIs
 *
 * Tests:
 *  A. GET /runs/:id/payslips for processed run → 200, one payslip result
 *  B. Skipped employees not in payslips list
 *  C. Run summary matches persisted totals
 *  D. GET /payslips/:id → 200, complete breakdown
 *  E. Individual payslip uses earnings_snapshot values (not recalculated)
 *  F. Salary structure change does not affect historical payslip
 *  G. GET /runs/invalid-id/payslips → 404
 *  H. GET /payslips/invalid-id → 404
 *  I. GET /runs/:id/payslips for draft run with no payslips → 200 empty list
 *  J. Swagger paths verified
 */
require('dotenv').config();
const http = require('http');
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST, port: process.env.DB_PORT,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

function request(method, path, body, token) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      method, hostname: 'localhost', port: 3000, path,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
    };
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (c) => (data += c));
      res.on('end', () => {
        try { resolve({ status: res.statusCode, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, body: data }); }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

function pass(msg) { console.log(`  ✅ PASS: ${msg}`); }
function fail(msg) { console.log(`  ❌ FAIL: ${msg}`); }
function check(cond, passMsg, failMsg) { cond ? pass(passMsg) : fail(failMsg); }

async function run() {
  console.log('\n=== Task 3: Payslip Retrieval API Tests ===\n');

  // ─── Login ──────────────────────────────────────────────────────────────────
  const login = await request('POST', '/api/v1/auth/login', {
    email: 'admin@company.com', password: 'Admin@123',
  });
  const token = login.body.data?.token;
  check(!!token, 'Logged in as Admin', 'Login failed');

  // ─── Get existing processed run and payslip from DB ─────────────────────────
  const runRow = await pool.query(
    "SELECT id, pay_month, pay_year, status, total_employees, total_gross::text, total_deductions::text, total_net::text FROM payroll_runs WHERE status='processed' AND deleted_at IS NULL LIMIT 1"
  );
  const processedRunId = runRow.rows[0]?.id;
  check(!!processedRunId, `Found processed run: ${processedRunId}`, 'No processed run found');

  const psRow = await pool.query(
    "SELECT id, gross_salary::text, total_deductions::text, net_salary::text, earnings_snapshot FROM payslips WHERE payroll_run_id=$1 AND deleted_at IS NULL LIMIT 1",
    [processedRunId]
  );
  const payslipId = psRow.rows[0]?.id;
  const savedSnap = psRow.rows[0]?.earnings_snapshot;
  check(!!payslipId, `Found payslip: ${payslipId}`, 'No payslip found');

  // ─── TEST A: List payslips for processed run ─────────────────────────────────
  console.log('\n--- Test A: GET /runs/:id/payslips for processed run ---');
  const listResp = await request('GET', `/api/v1/payroll/runs/${processedRunId}/payslips`, null, token);
  console.log(`  Status: ${listResp.status}`);
  check(listResp.status === 200, '200 OK', `Got ${listResp.status}`);
  check(listResp.body.success === true, 'success: true', 'success: false');
  const listData = listResp.body.data;
  check(Array.isArray(listData?.payslips), 'payslips is an array', 'payslips is not array');
  check(listData?.payslips.length > 0, `${listData?.payslips.length} payslip(s) in list`, 'Empty payslips list');
  console.log('\n  Payslips list response:');
  console.log(JSON.stringify(listData, null, 2));

  // ─── TEST B: Skipped employees not in list ───────────────────────────────────
  console.log('\n--- Test B: Skipped employees not in payslips list ---');
  // Employee 002 (Aarti) has no salary structure — should NOT appear
  const skippedInList = listData?.payslips.find(p => p.employeeCode === '002');
  check(!skippedInList, 'Skipped EMP 002 not in list', 'Skipped EMP 002 found in list!');
  const skippedSal1 = listData?.payslips.find(p => p.employeeCode === 'EMP-SAL-001');
  check(!skippedSal1, 'Skipped EMP-SAL-001 not in list', 'Found in list');

  // ─── TEST C: Run summary matches persisted totals ────────────────────────────
  console.log('\n--- Test C: Run summary matches persisted DB totals ---');
  const runSummary = listData?.run;
  const dbRun = runRow.rows[0];
  check(runSummary?.status === 'processed', 'Run status=processed', `Got ${runSummary?.status}`);
  check(String(runSummary?.totalGross) === String(dbRun.total_gross), `totalGross matches: ${runSummary?.totalGross}`, `Mismatch: API=${runSummary?.totalGross} DB=${dbRun.total_gross}`);
  check(String(runSummary?.totalNet) === String(dbRun.total_net), `totalNet matches: ${runSummary?.totalNet}`, `Mismatch: API=${runSummary?.totalNet} DB=${dbRun.total_net}`);
  check(parseInt(runSummary?.totalEmployees) === parseInt(dbRun.total_employees), `totalEmployees matches: ${runSummary?.totalEmployees}`, `Mismatch`);

  // ─── TEST D: GET individual payslip by ID ────────────────────────────────────
  console.log('\n--- Test D: GET /payslips/:id ---');
  const slipResp = await request('GET', `/api/v1/payroll/payslips/${payslipId}`, null, token);
  console.log(`  Status: ${slipResp.status}`);
  check(slipResp.status === 200, '200 OK', `Got ${slipResp.status}`);
  const slip = slipResp.body.data;
  console.log('\n  Individual payslip response:');
  console.log(JSON.stringify(slip, null, 2));

  // Check required fields present
  check(!!slip?.company?.name, `Company name: ${slip?.company?.name}`, 'Company name missing');
  check(!!slip?.employee?.fullName, `Employee: ${slip?.employee?.fullName}`, 'fullName missing');
  check(!!slip?.period?.payMonth, `Period payMonth: ${slip?.period?.payMonth}`, 'payMonth missing');
  check(!!slip?.attendance?.workingDays, `workingDays: ${slip?.attendance?.workingDays}`, 'workingDays missing');
  check(slip?.earnings?.earnedBasic !== undefined, `earnedBasic: ${slip?.earnings?.earnedBasic}`, 'earnedBasic missing');
  check(slip?.deductions?.pf !== undefined, `pf: ${slip?.deductions?.pf}`, 'pf missing');
  check(slip?.netSalary !== undefined, `netSalary: ${slip?.netSalary}`, 'netSalary missing');
  check(!!slip?.payslip?.payslipId, `payslipId: ${slip?.payslip?.payslipId}`, 'payslipId missing');

  // ─── TEST E: Values from earnings_snapshot, not recalculated ────────────────
  console.log('\n--- Test E: Values come from earnings_snapshot (not recalculated) ---');
  check(
    slip?.earnings?.earnedBasic === savedSnap.earnedBasic,
    `earnedBasic from snapshot: ${slip?.earnings?.earnedBasic} === DB: ${savedSnap.earnedBasic}`,
    `Mismatch: API=${slip?.earnings?.earnedBasic} snap=${savedSnap.earnedBasic}`
  );
  check(
    slip?.deductions?.pf === savedSnap.pf,
    `pf from snapshot: ${slip?.deductions?.pf} === DB: ${savedSnap.pf}`,
    `Mismatch: API=${slip?.deductions?.pf} snap=${savedSnap.pf}`
  );
  check(
    slip?.deductions?.professionalTax === savedSnap.professionalTax,
    `PT from snapshot: ${slip?.deductions?.professionalTax}`,
    `PT mismatch`
  );

  // ─── TEST F: Salary structure change does not affect historical payslip ───────
  console.log('\n--- Test F: Change salary structure, verify historical payslip unchanged ---');
  const empId = psRow.rows[0] ? (await pool.query("SELECT employee_id FROM payslips WHERE id=$1", [payslipId])).rows[0].employee_id : null;
  const origSalary = await pool.query("SELECT basic, hra, allowances FROM salary_structures WHERE employee_id=$1", [empId]);
  const orig = origSalary.rows[0];
  console.log(`  Original salary: basic=${orig.basic}, hra=${orig.hra}, allowances=${orig.allowances}`);

  // Change salary structure to a very different value
  await pool.query("UPDATE salary_structures SET basic=99999, hra=50000, allowances=30000 WHERE employee_id=$1", [empId]);
  console.log('  Changed salary to: basic=99999, hra=50000, allowances=30000');

  // Retrieve payslip again
  const slipAfter = await request('GET', `/api/v1/payroll/payslips/${payslipId}`, null, token);
  const slipDataAfter = slipAfter.body.data;

  check(
    slipDataAfter?.earnings?.earnedBasic === slip?.earnings?.earnedBasic,
    `earnedBasic unchanged after salary change: ${slipDataAfter?.earnings?.earnedBasic}`,
    `earnedBasic changed! Was ${slip?.earnings?.earnedBasic}, now ${slipDataAfter?.earnings?.earnedBasic}`
  );
  check(
    slipDataAfter?.netSalary === slip?.netSalary,
    `netSalary unchanged: ${slipDataAfter?.netSalary}`,
    `netSalary changed!`
  );

  // Restore original salary
  await pool.query(
    "UPDATE salary_structures SET basic=$1, hra=$2, allowances=$3 WHERE employee_id=$4",
    [orig.basic, orig.hra, orig.allowances, empId]
  );
  console.log('  Salary structure restored to original values.');
  pass('Salary restored');

  // ─── TEST G: Invalid payroll run ID → 404 ───────────────────────────────────
  console.log('\n--- Test G: GET /runs/invalid-uuid/payslips → 404 ---');
  const g = await request('GET', '/api/v1/payroll/runs/00000000-0000-0000-0000-000000000000/payslips', null, token);
  console.log(`  Status: ${g.status}`);
  check(g.status === 404, '404 Not Found', `Got ${g.status}`);

  // ─── TEST H: Invalid payslip ID → 404 ───────────────────────────────────────
  console.log('\n--- Test H: GET /payslips/invalid-uuid → 404 ---');
  const h = await request('GET', '/api/v1/payroll/payslips/00000000-0000-0000-0000-000000000000', null, token);
  console.log(`  Status: ${h.status}`);
  check(h.status === 404, '404 Not Found', `Got ${h.status}`);

  // ─── TEST I: Draft run with no payslips → 200 with empty list ───────────────
  console.log('\n--- Test I: Draft run with no payslips → 200 empty list ---');
  const draftRun = await request('POST', '/api/v1/payroll/runs', { payMonth: 9, payYear: 2026 }, token);
  const draftRunId = draftRun.body.data?.id;
  check(!!draftRunId, `Created draft run: ${draftRunId}`, 'Could not create draft run');

  const emptyList = await request('GET', `/api/v1/payroll/runs/${draftRunId}/payslips`, null, token);
  console.log(`  Status: ${emptyList.status}`);
  console.log('  Response:', JSON.stringify(emptyList.body, null, 2));
  check(emptyList.status === 200, '200 OK for draft run', `Got ${emptyList.status}`);
  check(Array.isArray(emptyList.body.data?.payslips) && emptyList.body.data.payslips.length === 0, 'Empty payslips array', 'Not empty or not array');
  check(emptyList.body.data?.run?.status === 'draft', 'Run status=draft returned', `Got ${emptyList.body.data?.run?.status}`);

  // Clean up draft run
  await pool.query("UPDATE payroll_runs SET deleted_at=CURRENT_TIMESTAMP WHERE id=$1", [draftRunId]);

  // ─── TEST J: Swagger paths ───────────────────────────────────────────────────
  console.log('\n--- Test J: Both endpoints in Swagger ---');
  const swaggerJsdoc = require('swagger-jsdoc');
  const spec = swaggerJsdoc({
    definition: { openapi: '3.0.0', info: { title: 't', version: '1' }, components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } } },
    apis: ['./src/modules/**/*.routes.js']
  });
  const paths = Object.keys(spec.paths || {});
  const runsPayslipsPath = paths.find(p => p === '/api/v1/payroll/runs/{id}/payslips');
  const payslipIdPath    = paths.find(p => p === '/api/v1/payroll/payslips/{id}');
  check(!!runsPayslipsPath && !!spec.paths[runsPayslipsPath]?.get, 'GET /api/v1/payroll/runs/{id}/payslips in Swagger', 'Missing');
  check(!!payslipIdPath && !!spec.paths[payslipIdPath]?.get, 'GET /api/v1/payroll/payslips/{id} in Swagger', 'Missing');

  console.log('\n=== Tests Complete ===');
  await pool.end();
}

run().catch(async (e) => {
  console.error('\n💥', e.message);
  await pool.end();
});
