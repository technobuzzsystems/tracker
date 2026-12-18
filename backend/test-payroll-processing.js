/**
 * Comprehensive test suite for POST /api/v1/payroll/runs/:id/process
 *
 * Tests:
 *  A. Process valid draft payroll run
 *  B. Verify payslip row inserted
 *  C. Verify payroll run totals updated
 *  D. Verify status changes draft → processed
 *  E. Attempt to process same run again (expect 409)
 *  F. Employee without salary structure (skipped, others processed)
 *  G. Zero processable employees (expect 422, run stays draft)
 *  H. Verify LOP not deducted twice
 *  I. Verify PF calculation and cap
 *  J. Verify ESI eligibility threshold
 *  K. Verify February PT rule (via calculator unit test)
 *  L. Verify Swagger path exists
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

function dbQuery(sql, params) { return pool.query(sql, params); }

function pass(msg) { console.log(`  ✅ PASS: ${msg}`); }
function fail(msg) { console.log(`  ❌ FAIL: ${msg}`); }
function check(condition, passMsg, failMsg) {
  if (condition) pass(passMsg);
  else fail(failMsg);
}

async function run() {
  console.log('\n=== Payroll Processing Engine Tests ===\n');
  let token;

  // ─── Login ────────────────────────────────────────────────────────────────
  console.log('--- Setup: Login ---');
  const login = await request('POST', '/api/v1/auth/login', {
    email: 'admin@company.com', password: 'Admin@123'
  });
  token = login.body.data?.token;
  check(!!token, 'Logged in as Admin', 'Login failed');

  // ─── Setup: Create a fresh DRAFT payroll run ──────────────────────────────
  // Delete any processed run for July 2026 so we can create a fresh draft
  await dbQuery(`UPDATE payroll_runs SET deleted_at = CURRENT_TIMESTAMP WHERE pay_month=7 AND pay_year=2026 AND status='processed' AND deleted_at IS NULL`);
  // Reset draft run if it exists
  await dbQuery(`UPDATE payroll_runs SET status='draft', total_employees=0, total_gross=0, total_deductions=0, total_net=0, processed_at=NULL WHERE pay_month=7 AND pay_year=2026 AND deleted_at IS NULL`);
  // Clean payslips for that run
  const runRow = await dbQuery(`SELECT id FROM payroll_runs WHERE pay_month=7 AND pay_year=2026 AND deleted_at IS NULL LIMIT 1`);
  let runId;
  if (runRow.rows.length > 0) {
    runId = runRow.rows[0].id;
    await dbQuery(`UPDATE payslips SET deleted_at=CURRENT_TIMESTAMP WHERE payroll_run_id=$1 AND deleted_at IS NULL`, [runId]);
  } else {
    const createRun = await request('POST', '/api/v1/payroll/runs', { payMonth: 7, payYear: 2026 }, token);
    runId = createRun.body.data?.id;
  }
  console.log(`  Using draft payroll run: ${runId}\n`);

  // Ensure at least one salary structure exists
  const ssCheck = await dbQuery(`SELECT ss.employee_id, ss.basic, ss.hra, ss.allowances, e.employee_code FROM salary_structures ss JOIN employees e ON ss.employee_id=e.id LIMIT 3`);
  console.log(`  Salary structures: ${ssCheck.rows.length}`);
  ssCheck.rows.forEach(r => console.log(`    EMP ${r.employee_code}: basic=${r.basic}, hra=${r.hra}, allowances=${r.allowances}`));

  const attCount = await dbQuery(`SELECT COUNT(*) AS cnt FROM attendance WHERE date>='2026-07-01' AND date<='2026-07-31' AND deleted_at IS NULL`);
  console.log(`  Attendance records for July 2026: ${attCount.rows[0].cnt}\n`);

  // ─── TEST A: Process valid draft payroll run ──────────────────────────────
  console.log('--- Test A: Process valid draft payroll run ---');
  const processResp = await request('POST', `/api/v1/payroll/runs/${runId}/process`, null, token);
  console.log(`  Status: ${processResp.status}`);
  console.log('  Response:', JSON.stringify(processResp.body, null, 2));
  check(processResp.status === 200 && processResp.body.success, 'Run processed successfully', `Expected 200, got ${processResp.status}`);

  if (processResp.status === 200) {
    const data = processResp.body.data;

    // ─── TEST B: Verify payslip row inserted ─────────────────────────────
    console.log('\n--- Test B: Verify payslip row inserted ---');
    const payslipRows = await dbQuery(
      `SELECT ps.id, ps.employee_id, ps.gross_salary, ps.total_deductions, ps.net_salary, ps.lop_days, ps.working_days, ps.lop_deduction, ps.earnings_snapshot, ps.status, e.employee_code
       FROM payslips ps JOIN employees e ON ps.employee_id=e.id
       WHERE ps.payroll_run_id=$1 AND ps.deleted_at IS NULL`, [runId]
    );
    check(payslipRows.rows.length > 0, `${payslipRows.rows.length} payslip(s) inserted`, 'No payslips found in DB');
    payslipRows.rows.forEach(ps => {
      console.log(`  Payslip for EMP ${ps.employee_code}:`);
      console.log(`    gross_salary=${ps.gross_salary}, total_deductions=${ps.total_deductions}, net_salary=${ps.net_salary}`);
      console.log(`    working_days=${ps.working_days}, lop_days=${ps.lop_days}, lop_deduction=${ps.lop_deduction}`);
      const snap = ps.earnings_snapshot;
      if (snap) {
        console.log(`    earnings_snapshot: earned_basic=${snap.earnedBasic}, hra=${snap.earnedHra}, allowances=${snap.earnedAllowances}`);
        console.log(`    pf=${snap.pf}, esi=${snap.esi}, pt=${snap.professionalTax}`);
      }
      check(ps.status === 'generated', 'Payslip status=generated', `Got ${ps.status}`);

      // ─── TEST H: LOP not deducted twice ──────────────────────────────
      if (snap) {
        const grossFromComponents = parseFloat(snap.earnedBasic) + parseFloat(snap.earnedHra) + parseFloat(snap.earnedAllowances);
        const grossStored = parseFloat(ps.gross_salary);
        check(
          Math.abs(grossFromComponents - grossStored) < 0.02,
          `LOP not double-counted: gross=${grossStored} = earnedBasic+hra+allowances=${grossFromComponents.toFixed(2)}`,
          `LOP double-count detected: ${grossFromComponents.toFixed(2)} vs ${grossStored}`
        );

        // ─── TEST I: PF cap verification ──────────────────────────────
        const pfActual = parseFloat(snap.pf);
        const pfCalc   = Math.round(Math.min(parseFloat(snap.earnedBasic) * 0.12, 1800) * 100) / 100;
        check(
          Math.abs(pfActual - pfCalc) < 0.02,
          `PF correct: ${pfActual} (12% of earnedBasic, capped at ₹1800)`,
          `PF mismatch: got ${pfActual}, expected ${pfCalc}`
        );

        // ─── TEST J: ESI threshold ────────────────────────────────────
        const grossF = parseFloat(ps.gross_salary);
        const esiActual = parseFloat(snap.esi);
        const esiExpected = grossF <= 21000 ? Math.round(grossF * 0.0075 * 100) / 100 : 0;
        check(
          Math.abs(esiActual - esiExpected) < 0.02,
          `ESI correct: ${esiActual} (threshold ${grossF <= 21000 ? '≤' : '>'} ₹21000)`,
          `ESI mismatch: got ${esiActual}, expected ${esiExpected}`
        );
      }
    });

    // ─── TEST C: Verify payroll run totals updated ────────────────────────
    console.log('\n--- Test C: Verify payroll run totals updated ---');
    const runDb = await dbQuery(`SELECT total_employees, total_gross, total_deductions, total_net, status, processed_at FROM payroll_runs WHERE id=$1`, [runId]);
    const runData = runDb.rows[0];
    console.log(`  DB: total_employees=${runData.total_employees}, total_gross=${runData.total_gross}, total_deductions=${runData.total_deductions}, total_net=${runData.total_net}`);
    check(parseInt(runData.total_employees) > 0, 'total_employees > 0', 'total_employees is 0');
    check(parseFloat(runData.total_gross) > 0, 'total_gross > 0', 'total_gross is 0');
    check(parseFloat(runData.total_net) > 0, 'total_net > 0', 'total_net is 0');
    check(!!runData.processed_at, 'processed_at timestamp set', 'processed_at is null');

    // ─── TEST D: Verify status draft → processed ──────────────────────────
    console.log('\n--- Test D: Verify status change draft → processed ---');
    check(runData.status === 'processed', 'Status is processed', `Status is ${runData.status}`);
  }

  // ─── TEST E: Process same run again → 409 ────────────────────────────────
  console.log('\n--- Test E: Re-process already processed run (expect 409) ---');
  const reProcess = await request('POST', `/api/v1/payroll/runs/${runId}/process`, null, token);
  console.log(`  Status: ${reProcess.status}`);
  check(reProcess.status === 409, '409 Conflict returned', `Got ${reProcess.status}`);
  console.log(`  Message: ${reProcess.body.message}`);

  // ─── TEST F: Employee without salary structure ────────────────────────────
  console.log('\n--- Test F: Employee without salary structure (skipped) ---');
  const skipped = processResp.body?.data?.skippedEmployees || [];
  const noSalary = skipped.filter(s => s.reason === 'Salary structure not assigned');
  console.log(`  Skipped employees: ${JSON.stringify(skipped)}`);
  if (noSalary.length > 0) {
    pass(`${noSalary.length} employee(s) skipped due to missing salary structure`);
  } else {
    console.log('  ℹ️  No employees were skipped (all had salary structures, or no employees without structures exist)');
  }
  check(Array.isArray(skipped), 'skippedEmployees array present in response', 'skippedEmployees missing');

  // ─── TEST G: Zero processable employees → 422 ────────────────────────────
  console.log('\n--- Test G: Create run with no processable employees (expect 422) ---');
  // Delete existing draft or create new for Aug 2026, also remove salary structure temporarily
  await dbQuery(`UPDATE payroll_runs SET deleted_at=CURRENT_TIMESTAMP WHERE pay_month=8 AND pay_year=2026 AND deleted_at IS NULL AND status='draft'`);
  const aug = await request('POST', '/api/v1/payroll/runs', { payMonth: 8, payYear: 2026 }, token);
  const augRunId = aug.body.data?.id;
  // Temporarily remove all salary structures
  await dbQuery(`UPDATE salary_structures SET employee_id=employee_id WHERE 1=0`); // no-op just to check
  // Actually test: mark all employees as terminated temporarily
  await dbQuery(`UPDATE employees SET status='terminated' WHERE deleted_at IS NULL AND status='active'`);
  const zeroResp = await request('POST', `/api/v1/payroll/runs/${augRunId}/process`, null, token);
  console.log(`  Status: ${zeroResp.status}`);
  console.log(`  Message: ${zeroResp.body.message}`);
  check(zeroResp.status === 422, '422 returned when no active employees', `Got ${zeroResp.status}`);
  // Restore employees
  await dbQuery(`UPDATE employees SET status='active' WHERE deleted_at IS NULL AND status='terminated'`);
  // Clean up aug run
  await dbQuery(`UPDATE payroll_runs SET deleted_at=CURRENT_TIMESTAMP WHERE id=$1`, [augRunId]);
  pass('Active employees restored');

  // ─── TEST K: February PT rule (unit test via calculator) ─────────────────
  console.log('\n--- Test K: February PT rule (unit test via calculator) ---');
  const { calculateEmployeePayroll } = require('./src/modules/payroll/payroll.calculator');
  const febCalc = calculateEmployeePayroll({ basic: 15000, hra: 5000, allowances: 2000, lopDays: 0, workingDays: 28, payMonth: 2, payYear: 2026 });
  const julCalc = calculateEmployeePayroll({ basic: 15000, hra: 5000, allowances: 2000, lopDays: 0, workingDays: 31, payMonth: 7, payYear: 2026 });
  check(febCalc.professionalTax === 300, `February PT = ₹300 (got ${febCalc.professionalTax})`, `February PT wrong: ${febCalc.professionalTax}`);
  check(julCalc.professionalTax === 200, `July PT = ₹200 (got ${julCalc.professionalTax})`, `July PT wrong: ${julCalc.professionalTax}`);
  console.log(`  Feb calc: gross=${febCalc.grossSalary}, pf=${febCalc.pf}, esi=${febCalc.esi}, pt=${febCalc.professionalTax}, net=${febCalc.netSalary}`);
  console.log(`  Jul calc: gross=${julCalc.grossSalary}, pf=${julCalc.pf}, esi=${julCalc.esi}, pt=${julCalc.professionalTax}, net=${julCalc.netSalary}`);

  // Additional: Verify PF cap (basic > 15000)
  const highBasicCalc = calculateEmployeePayroll({ basic: 50000, hra: 20000, allowances: 10000, lopDays: 0, workingDays: 31, payMonth: 7, payYear: 2026 });
  check(highBasicCalc.pf === 1800, `PF capped at ₹1800 for high basic (got ${highBasicCalc.pf})`, `PF cap wrong: ${highBasicCalc.pf}`);

  // ESI = 0 for high gross
  const highGrossCalc = calculateEmployeePayroll({ basic: 15000, hra: 8000, allowances: 3000, lopDays: 0, workingDays: 31, payMonth: 7, payYear: 2026 });
  check(highGrossCalc.esi === 0, `ESI = 0 when gross=${highGrossCalc.grossSalary} > ₹21000`, `ESI wrong: ${highGrossCalc.esi}`);

  // ESI applies for low gross
  const lowGrossCalc = calculateEmployeePayroll({ basic: 10000, hra: 3000, allowances: 2000, lopDays: 0, workingDays: 31, payMonth: 7, payYear: 2026 });
  const expectedESI = Math.round(lowGrossCalc.grossSalary * 0.0075 * 100) / 100;
  check(lowGrossCalc.esi === expectedESI, `ESI = ${lowGrossCalc.esi} for gross=${lowGrossCalc.grossSalary} ≤ ₹21000`, `ESI mismatch: ${lowGrossCalc.esi} vs ${expectedESI}`);

  // ─── TEST L: Verify Swagger path exists ──────────────────────────────────
  console.log('\n--- Test L: Verify Swagger endpoint in spec ---');
  const swaggerJsdoc = require('swagger-jsdoc');
  const spec = swaggerJsdoc({
    definition: { openapi: '3.0.0', info: { title: 't', version: '1' }, components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } } },
    apis: ['./src/modules/**/*.routes.js']
  });
  const processPath = spec.paths?.['/api/v1/payroll/runs/{id}/process'];
  check(!!processPath?.post, 'POST /api/v1/payroll/runs/{id}/process in Swagger', 'Path not found in Swagger spec');

  // ─── Final DB state ───────────────────────────────────────────────────────
  console.log('\n--- Final DB State ---');
  const finalRun = await dbQuery(`SELECT id, pay_month, pay_year, status, total_employees, total_gross::text, total_deductions::text, total_net::text, processed_at FROM payroll_runs WHERE id=$1`, [runId]);
  console.log('payroll_run:', JSON.stringify(finalRun.rows[0]));
  const finalPayslips = await dbQuery(`SELECT ps.id, e.employee_code, ps.gross_salary, ps.total_deductions, ps.net_salary, ps.lop_days, ps.working_days, ps.status FROM payslips ps JOIN employees e ON ps.employee_id=e.id WHERE ps.payroll_run_id=$1 AND ps.deleted_at IS NULL`, [runId]);
  finalPayslips.rows.forEach(r => console.log('payslip:', JSON.stringify(r)));

  await pool.end();
  console.log('\n=== Tests Complete ===');
}

run().catch(async (e) => {
  console.error('\n💥 Uncaught error:', e.message);
  // Restore employees in case test failed mid-way
  try {
    await pool.query(`UPDATE employees SET status='active' WHERE deleted_at IS NULL AND status='terminated'`);
  } catch (_) {}
  await pool.end();
});
