/**
 * Task 4 — PDF Generation Tests + Final E2E Flow
 *
 *  A.  Download PDF for valid payslip ID → 200, application/pdf, correct filename
 *  B.  PDF starts with %PDF signature
 *  C.  PDF is non-empty
 *  D.  PDF contains required text fields (content verification via buffer inspection)
 *  E.  PDF monetary values match GET /payslips/:id
 *  F.  LOP deduction NOT counted in Total Deductions
 *  G.  Salary structure change does not affect historical PDF
 *  H.  Invalid UUID → 404
 *  I.  Swagger path verified
 *  J.  Regression: prior tests still pass
 * E2E: Complete fresh payroll flow
 */
require('dotenv').config();
const http = require('http');
const fs   = require('fs');
const path = require('path');
const { Pool } = require('pg');

process.on('uncaughtException', (err) => {
  console.error('!!! UNCAUGHT EXCEPTION !!!', err);
  process.exit(1);
});
process.on('unhandledRejection', (reason, p) => {
  console.error('!!! UNHANDLED REJECTION !!!', reason);
  process.exit(1);
});

const pool = new Pool({
  host: process.env.DB_HOST, port: process.env.DB_PORT,
  user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

// ─── HTTP helpers ─────────────────────────────────────────────────────────────
function request(method, urlPath, body, token) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const options = {
      method, hostname: 'localhost', port: 3000, path: urlPath,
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
        try { resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(data) }); }
        catch { resolve({ status: res.statusCode, headers: res.headers, body: data }); }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

/** Download binary response (PDF) */
function downloadBinary(urlPath, token) {
  return new Promise((resolve, reject) => {
    console.log('    [DEBUG] downloadBinary called for', urlPath);
    const options = {
      method: 'GET', hostname: 'localhost', port: 3000, path: urlPath,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    };
    const req = http.request(options, (res) => {
      console.log('    [DEBUG] downloadBinary got response status', res.statusCode);
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        console.log('    [DEBUG] downloadBinary response end, returning', chunks.length, 'chunks');
        resolve({
          status: res.statusCode,
          headers: res.headers,
          buffer: Buffer.concat(chunks),
        });
      });
    });
    req.on('error', (err) => {
      console.error('    [DEBUG] downloadBinary req error', err);
      reject(err);
    });
    req.end();
    console.log('    [DEBUG] downloadBinary req.end() called');
  });
}

function pass(msg) { console.log(`  ✅ PASS: ${msg}`); }
function fail(msg) { console.log(`  ❌ FAIL: ${msg}`); }
function check(cond, passMsg, failMsg) { cond ? pass(passMsg) : fail(failMsg); return cond; }

async function main() {
  console.log('\n=== Task 4: PDF Generation Tests + Final E2E ===\n');
  const tmpDir = path.join(__dirname, 'tmp-pdf-test');
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir);

  // ─── Login ─────────────────────────────────────────────────────────────────
  const login = await request('POST', '/api/v1/auth/login', { email: 'admin@company.com', password: 'Admin@123' });
  const token = login.body.data?.token;
  check(!!token, 'Logged in as Admin', 'Login failed');

  // ─── Get existing payslip ──────────────────────────────────────────────────
  const psRow = await pool.query(
    "SELECT ps.id, e.employee_code, pr.pay_month, pr.pay_year FROM payslips ps JOIN payroll_runs pr ON ps.payroll_run_id=pr.id JOIN employees e ON ps.employee_id=e.id WHERE ps.deleted_at IS NULL LIMIT 1"
  );
  const payslipId   = psRow.rows[0]?.id;
  const empCode     = psRow.rows[0]?.employee_code;
  const payMonth    = psRow.rows[0]?.pay_month;
  const payYear     = psRow.rows[0]?.pay_year;
  const expectedFilename = `payslip-${empCode}-${String(payMonth).padStart(2,'0')}-${payYear}.pdf`;
  console.log(`  Using payslipId: ${payslipId}`);
  console.log(`  Expected filename: ${expectedFilename}\n`);

  // ─── TEST A: Download PDF ──────────────────────────────────────────────────
  console.log('--- Test A: Download PDF for valid payslip ID ---');
  const pdfResp = await downloadBinary(`/api/v1/payroll/payslips/${payslipId}/pdf`, token);
  console.log(`  Status: ${pdfResp.status}`);
  console.log(`  Content-Type: ${pdfResp.headers['content-type']}`);
  console.log(`  Content-Disposition: ${pdfResp.headers['content-disposition']}`);
  console.log(`  File size: ${pdfResp.buffer.length} bytes`);
  check(pdfResp.status === 200, '200 OK', `Got ${pdfResp.status}`);
  check(
    pdfResp.headers['content-type']?.includes('application/pdf'),
    'Content-Type: application/pdf',
    `Wrong content-type: ${pdfResp.headers['content-type']}`
  );
  check(
    pdfResp.headers['content-disposition']?.includes(expectedFilename),
    `Content-Disposition includes: ${expectedFilename}`,
    `Wrong filename: ${pdfResp.headers['content-disposition']}`
  );

  // Save PDF for inspection
  const pdfPath = path.join(tmpDir, expectedFilename);
  fs.writeFileSync(pdfPath, pdfResp.buffer);
  console.log(`  Saved to: ${pdfPath}`);

  // ─── TEST B: PDF signature ─────────────────────────────────────────────────
  console.log('\n--- Test B: PDF starts with %PDF signature ---');
  const sig = pdfResp.buffer.slice(0, 4).toString('ascii');
  check(sig === '%PDF', `PDF signature: ${sig}`, `Bad signature: ${sig}`);

  // ─── TEST C: Non-empty ─────────────────────────────────────────────────────
  console.log('\n--- Test C: PDF is non-empty ---');
  check(pdfResp.buffer.length > 2000, `PDF size ${pdfResp.buffer.length} bytes > 2000`, `Too small: ${pdfResp.buffer.length}`);

  // ─── TEST D: PDF content check (readable text in PDF stream) ──────────────
  console.log('\n--- Test D: PDF contains required fields ---');
  const pdfText = pdfResp.buffer.toString('latin1'); // raw PDF bytes as string

  // PDFKit embeds text as readable strings in the PDF stream
  const requiredStrings = [
    ['Company Name',        'Company Name (Fallback Check)'],
    ['PAYSLIP',             'PAYSLIP title'],
    [String(payMonth === 7 ? 'July' : payMonth), 'Payroll Month'],
    [String(payYear),       'Payroll Year'],
    [empCode,               'Employee Code'],
    ['Working Days',        'Attendance section'],
    ['Payable',             'Payable Days label'],
    ['Basic Salary',        'Earned Basic label'],
    ['House Rent Allowance','HRA label'],
    ['Allowances',          'Allowances label'],
    ['Gross Earnings',      'Gross Salary label'],
    ['Provident Fund',      'PF label'],
    ['ESI',                 'ESI label'],
    ['Professional Tax',    'PT label'],
    ['Total Deductions',    'Total Deductions label'],
    ['NET PAY',             'NET PAY section'],
    ['computer-generated',  'Footer disclaimer'],
  ];

  requiredStrings.forEach(([str, label]) => {
    check(pdfText.includes(str), `Contains "${label}"`, `Missing: ${label} ("${str}")`);
  });

  // ─── TEST E: PDF monetary values match GET /payslips/:id ──────────────────
  console.log('\n--- Test E: PDF monetary values match payslip JSON ---');
  const jsonResp = await request('GET', `/api/v1/payroll/payslips/${payslipId}`, null, token);
  const slip = jsonResp.body.data;
  const slipEarnings    = slip.earnings;
  const slipDeductions  = slip.deductions;
  const slipNet         = slip.netSalary;

  // Verify key monetary values appear in PDF (as formatted strings)
  const formatForPDF = (v) => {
    const num = parseFloat(v);
    return isNaN(num) ? '0.00' : num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const monetaryChecks = [
    [slipEarnings?.grossSalary, 'Gross Salary value'],
    [slipDeductions?.totalDeductions, 'Total Deductions value'],
    [slipNet, 'Net Pay value'],
  ];

  monetaryChecks.forEach(([val, label]) => {
    const formatted = formatForPDF(val);
    check(
      pdfText.includes(formatted) || pdfText.includes(String(parseFloat(val))),
      `${label} (${formatted}) present in PDF`,
      `${label} (${formatted}) NOT in PDF`
    );
  });
  console.log(`  JSON gross=${slipEarnings?.grossSalary}, deductions=${slipDeductions?.totalDeductions}, net=${slipNet}`);

  // ─── TEST F: LOP Deduction not added to Total Deductions ──────────────────
  console.log('\n--- Test F: LOP deduction is informational (not in Total Deductions) ---');
  const lopDeductionNum   = parseFloat(slipDeductions?.lopDeduction || 0);
  const totalDeductionNum = parseFloat(slipDeductions?.totalDeductions || 0);
  const pfNum             = parseFloat(slipDeductions?.pf || 0);
  const esiNum            = parseFloat(slipDeductions?.esi || 0);
  const ptNum             = parseFloat(slipDeductions?.professionalTax || 0);
  const sumWithoutLOP     = Math.round((pfNum + esiNum + ptNum) * 100) / 100;

  check(
    Math.abs(totalDeductionNum - sumWithoutLOP) < 0.02,
    `Total Deductions (${totalDeductionNum}) = PF+ESI+PT (${sumWithoutLOP}), LOP excluded`,
    `LOP may be double-counted: total=${totalDeductionNum}, PF+ESI+PT=${sumWithoutLOP}`
  );
  console.log(`  PF=${pfNum}, ESI=${esiNum}, PT=${ptNum}, LOP=${lopDeductionNum}, Total=${totalDeductionNum}`);

  // ─── TEST G: Salary change → historical PDF unchanged ─────────────────────
  console.log('\n--- Test G: Salary structure change does not affect historical PDF ---');
  const empRow  = await pool.query("SELECT employee_id FROM payslips WHERE id=$1", [payslipId]);
  const empId   = empRow.rows[0]?.employee_id;
  const origRow = await pool.query("SELECT basic, hra, allowances FROM salary_structures WHERE employee_id=$1", [empId]);
  const orig    = origRow.rows[0];

  await pool.query("UPDATE salary_structures SET basic=88888, hra=44444, allowances=22222 WHERE employee_id=$1", [empId]);
  console.log('  Changed salary to: basic=88888, hra=44444, allowances=22222');

  const pdfAfter = await downloadBinary(`/api/v1/payroll/payslips/${payslipId}/pdf`, token);
  const pdfAfterText = pdfAfter.buffer.toString('latin1');

  // Net pay must still be the original value
  const origNetFormatted = formatForPDF(slipNet);
  check(
    pdfAfterText.includes(origNetFormatted) || pdfAfterText.includes(String(parseFloat(slipNet))),
    `Historical net pay ${origNetFormatted} unchanged in PDF after salary change`,
    `Net pay changed in PDF after salary modification!`
  );
  // PDF should NOT contain 88888 (the new basic) as an earned value
  check(
    !pdfAfterText.includes('88,888') && !pdfAfterText.includes('88888'),
    'New salary value (88888) not in historical PDF',
    'Historical PDF now shows new salary value!'
  );

  // Restore
  await pool.query("UPDATE salary_structures SET basic=$1, hra=$2, allowances=$3 WHERE employee_id=$4",
    [orig.basic, orig.hra, orig.allowances, empId]);
  pass('Salary structure restored');

  // ─── TEST H: Invalid UUID → 404 ───────────────────────────────────────────
  console.log('\n--- Test H: Invalid payslip UUID → 404 ---');
  const invResp = await downloadBinary('/api/v1/payroll/payslips/00000000-0000-0000-0000-000000000000/pdf', token);
  console.log(`  Status: ${invResp.status}`);
  check(invResp.status === 404, '404 Not Found', `Got ${invResp.status}`);

  // ─── TEST I: Swagger ───────────────────────────────────────────────────────
  console.log('\n--- Test I: PDF endpoint in Swagger ---');
  const swaggerJsdoc = require('swagger-jsdoc');
  const spec = swaggerJsdoc({
    definition: { openapi: '3.0.0', info: { title: 't', version: '1' }, components: { securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer' } } } },
    apis: ['./src/modules/**/*.routes.js']
  });
  const pdfPath2 = spec.paths?.['/api/v1/payroll/payslips/{id}/pdf'];
  check(!!pdfPath2?.get, 'GET /api/v1/payroll/payslips/{id}/pdf in Swagger', 'Missing');

  // ─── TEST J: Regression ────────────────────────────────────────────────────
  console.log('\n--- Test J: Regression tests ---');
  // Salary Structure: GET should still work
  const ssEmpId = (await pool.query("SELECT employee_id FROM salary_structures LIMIT 1")).rows[0]?.employee_id;
  const ssResp = await request('GET', `/api/v1/employees/${ssEmpId}/salary-structure`, null, token);
  check(ssResp.status === 200, 'Salary Structure GET still works', `Got ${ssResp.status}`);

  // Payroll run list
  const prResp = await request('GET', '/api/v1/payroll/runs', null, token);
  check(prResp.status === 200, 'Payroll runs list still works', `Got ${prResp.status}`);

  // Payslip list
  const runId = psRow.rows[0] ? (await pool.query("SELECT payroll_run_id FROM payslips WHERE id=$1", [payslipId])).rows[0].payroll_run_id : null;
  const slipListResp = await request('GET', `/api/v1/payroll/runs/${runId}/payslips`, null, token);
  check(slipListResp.status === 200, 'Payslip list still works', `Got ${slipListResp.status}`);

  // Individual payslip JSON
  const slipJsonResp = await request('GET', `/api/v1/payroll/payslips/${payslipId}`, null, token);
  check(slipJsonResp.status === 200, 'Individual payslip JSON still works', `Got ${slipJsonResp.status}`);

  // Re-process should still 409
  const reProcess = await request('POST', `/api/v1/payroll/runs/${runId}/process`, null, token);
  check(reProcess.status === 409, 'Re-process still returns 409', `Got ${reProcess.status}`);

  // ═══════════════════════════════════════════════════════════════════════════
  // FINAL E2E FLOW: complete fresh payroll run for August 2026
  // ═══════════════════════════════════════════════════════════════════════════
  console.log('\n\n══════════════════════════════════════════════');
  console.log('  FINAL END-TO-END BACKEND POC FLOW');
  console.log('══════════════════════════════════════════════\n');

  // Step 1: Login (already done)
  console.log('Step 1: Login as Admin — ✅ already authenticated\n');

  // Step 2: Confirm active employee with salary structure
  console.log('Step 2: Active employee with salary structure');
  const e2eEmp = await pool.query(
    "SELECT ss.employee_id, ss.basic, ss.hra, ss.allowances, e.employee_code, e.first_name, e.last_name FROM salary_structures ss JOIN employees e ON ss.employee_id=e.id AND e.deleted_at IS NULL AND e.status='active' LIMIT 1"
  );
  const e2eEmpId   = e2eEmp.rows[0]?.employee_id;
  const e2eEmpCode = e2eEmp.rows[0]?.employee_code;
  console.log(`  Employee: ${e2eEmp.rows[0]?.first_name} ${e2eEmp.rows[0]?.last_name} (${e2eEmpCode})`);
  console.log(`  Salary: basic=${e2eEmp.rows[0]?.basic}, hra=${e2eEmp.rows[0]?.hra}, allowances=${e2eEmp.rows[0]?.allowances}`);

  // Step 3: Salary structure GET
  console.log('\nStep 3: Verify salary structure via API');
  const ssGet = await request('GET', `/api/v1/employees/${e2eEmpId}/salary-structure`, null, token);
  console.log(`  GET salary-structure → ${ssGet.status}`);
  check(ssGet.status === 200, 'Salary structure confirmed', `Got ${ssGet.status}`);

  // Step 4: Insert fresh attendance for August 2026 (if not exists)
  console.log('\nStep 4: Ensure attendance data exists for Aug 2026');
  const augAtt = await pool.query(
    "SELECT COUNT(*) AS c FROM attendance WHERE employee_id=$1 AND date>='2026-08-01' AND date<='2026-08-31' AND deleted_at IS NULL",
    [e2eEmpId]
  );
  if (parseInt(augAtt.rows[0].c) < 5) {
    // Insert 20 present days
    const dates = ['2026-08-04','2026-08-05','2026-08-06','2026-08-07','2026-08-11',
                   '2026-08-12','2026-08-13','2026-08-14','2026-08-18','2026-08-19',
                   '2026-08-20','2026-08-21','2026-08-25','2026-08-26','2026-08-27',
                   '2026-08-28','2026-08-01','2026-08-22','2026-08-29','2026-08-08'];
    for (const d of dates) {
      try {
        await pool.query(
          "INSERT INTO attendance(employee_id,date,status,created_by,updated_by) VALUES($1,$2,'present',$3,$3) ON CONFLICT DO NOTHING",
          [e2eEmpId, d, (await pool.query("SELECT id FROM users WHERE email='admin@company.com' LIMIT 1")).rows[0].id]
        );
      } catch (_) {}
    }
    // Insert 2 absent days for LOP test
    try {
      await pool.query("INSERT INTO attendance(employee_id,date,status,created_by,updated_by) VALUES($1,'2026-08-10','absent',$2,$2) ON CONFLICT DO NOTHING",
        [e2eEmpId, (await pool.query("SELECT id FROM users WHERE email='admin@company.com' LIMIT 1")).rows[0].id]);
    } catch (_) {}
    console.log('  Inserted attendance records for August 2026');
  } else {
    console.log(`  Attendance records already exist: ${augAtt.rows[0].c}`);
  }

  // Step 5: Delete any existing Aug 2026 run and create fresh draft
  console.log('\nStep 5: Create fresh draft payroll run for August 2026');
  await pool.query("UPDATE payroll_runs SET deleted_at=CURRENT_TIMESTAMP WHERE pay_month=8 AND pay_year=2026 AND deleted_at IS NULL");
  const createRun = await request('POST', '/api/v1/payroll/runs', { payMonth: 8, payYear: 2026 }, token);
  const e2eRunId = createRun.body.data?.id;
  check(!!e2eRunId, `Draft run created: ${e2eRunId}`, 'Failed to create run');
  console.log(`  Payroll run: ${e2eRunId}, status: ${createRun.body.data?.status}`);

  // Step 6: Process payroll
  console.log('\nStep 6: Process payroll run');
  const e2eProcess = await request('POST', `/api/v1/payroll/runs/${e2eRunId}/process`, null, token);
  console.log(`  POST /process → ${e2eProcess.status}`);
  console.log('  Response:', JSON.stringify(e2eProcess.body?.data, null, 2));
  check(e2eProcess.status === 200, 'Payroll processed successfully', `Got ${e2eProcess.status}`);

  // Step 7: Verify processed status and totals
  console.log('\nStep 7: Verify processed run status and totals');
  const e2eRunGet = await request('GET', `/api/v1/payroll/runs/${e2eRunId}`, null, token);
  const e2eRun = e2eRunGet.body.data;
  check(e2eRun?.status === 'processed', `Status: ${e2eRun?.status}`, `Status wrong: ${e2eRun?.status}`);
  check(parseFloat(e2eRun?.totalGross || e2eRun?.total_gross) > 0, 'totalGross > 0', 'totalGross is 0');
  check(!!e2eRun?.processedAt || !!e2eRun?.processed_at, 'processedAt set', 'processedAt missing');

  // Step 8: Get payslips list
  console.log('\nStep 8: Get payslips list for run');
  const e2eList = await request('GET', `/api/v1/payroll/runs/${e2eRunId}/payslips`, null, token);
  check(e2eList.status === 200, '200 OK', `Got ${e2eList.status}`);
  check(e2eList.body.data?.payslips?.length > 0, `${e2eList.body.data?.payslips?.length} payslip(s)`, 'No payslips');
  console.log('  Payslips list summary:', JSON.stringify(e2eList.body.data?.run, null, 2));
  const e2ePayslip = e2eList.body.data?.payslips?.[0];
  console.log('  First payslip:', JSON.stringify(e2ePayslip, null, 2));

  // Step 9: Individual payslip JSON
  const e2ePayslipId = e2ePayslip?.payslipId;
  console.log('\nStep 9: Get individual payslip JSON');
  const e2eSlipJson = await request('GET', `/api/v1/payroll/payslips/${e2ePayslipId}`, null, token);
  check(e2eSlipJson.status === 200, '200 OK', `Got ${e2eSlipJson.status}`);
  const e2eSlip = e2eSlipJson.body.data;
  console.log('  Company:', e2eSlip?.company?.name);
  console.log('  Employee:', e2eSlip?.employee?.fullName);
  console.log('  Period:', `${e2eSlip?.period?.payMonth}/${e2eSlip?.period?.payYear}`);
  console.log('  Gross:', e2eSlip?.earnings?.grossSalary, '| Deductions:', e2eSlip?.deductions?.totalDeductions, '| Net:', e2eSlip?.netSalary);
  console.log('  LOP days:', e2eSlip?.attendance?.lopDays, '| Payable days:', e2eSlip?.attendance?.payableDays);
  console.log('  PF:', e2eSlip?.deductions?.pf, '| ESI:', e2eSlip?.deductions?.esi, '| PT:', e2eSlip?.deductions?.professionalTax);

  // Step 10: Download payslip PDF
  console.log('\nStep 10: Download payslip PDF');
  const e2ePdfResp = await downloadBinary(`/api/v1/payroll/payslips/${e2ePayslipId}/pdf`, token);
  console.log(`  Status: ${e2ePdfResp.status}, Size: ${e2ePdfResp.buffer.length} bytes`);
  console.log(`  Content-Disposition: ${e2ePdfResp.headers['content-disposition']}`);
  const e2ePdfPath = path.join(tmpDir, `e2e-${e2ePayslipId}.pdf`);
  fs.writeFileSync(e2ePdfPath, e2ePdfResp.buffer);
  console.log(`  Saved to: ${e2ePdfPath}`);
  check(e2ePdfResp.status === 200, '200 OK', `Got ${e2ePdfResp.status}`);
  check(e2ePdfResp.buffer.slice(0,4).toString('ascii') === '%PDF', 'Valid PDF signature', 'Invalid PDF');

  // Step 11: Verify PDF values match JSON
  console.log('\nStep 11: Verify PDF values match JSON');
  const e2ePdfText = e2ePdfResp.buffer.toString('latin1');
  const e2eGrossFormatted = parseFloat(e2eSlip?.earnings?.grossSalary).toLocaleString('en-IN', {minimumFractionDigits:2,maximumFractionDigits:2});
  const e2eNetFormatted   = parseFloat(e2eSlip?.netSalary).toLocaleString('en-IN', {minimumFractionDigits:2,maximumFractionDigits:2});
  check(e2ePdfText.includes(e2eGrossFormatted) || e2ePdfText.includes(String(parseFloat(e2eSlip?.earnings?.grossSalary))),
    `Gross ${e2eGrossFormatted} in PDF`, 'Gross value mismatch');
  check(e2ePdfText.includes(e2eNetFormatted) || e2ePdfText.includes(String(parseFloat(e2eSlip?.netSalary))),
    `Net ${e2eNetFormatted} in PDF`, 'Net value mismatch');
  check(e2ePdfText.includes('TechnoBuzz Systems'), 'Company name in E2E PDF', 'Missing company');
  check(e2ePdfText.includes(e2eEmpCode), `Employee code ${e2eEmpCode} in E2E PDF`, 'Missing empCode');
  check(e2ePdfText.includes('August'), 'August in E2E PDF', 'Month missing');

  console.log('\n══════════════════════════════════════════════');
  console.log('  E2E FLOW COMPLETE');
  console.log('══════════════════════════════════════════════');
  console.log('\n  E2E Payroll Calculation Details:');
  console.log(`    fixedGross:      ${e2eSlip?.earnings?.fixedGross}`);
  console.log(`    earnedBasic:     ${e2eSlip?.earnings?.earnedBasic}`);
  console.log(`    earnedHra:       ${e2eSlip?.earnings?.earnedHra}`);
  console.log(`    earnedAllowances:${e2eSlip?.earnings?.earnedAllowances}`);
  console.log(`    grossSalary:     ${e2eSlip?.earnings?.grossSalary}`);
  console.log(`    pf:              ${e2eSlip?.deductions?.pf}`);
  console.log(`    esi:             ${e2eSlip?.deductions?.esi}`);
  console.log(`    professionalTax: ${e2eSlip?.deductions?.professionalTax}`);
  console.log(`    lopDeduction:    ${e2eSlip?.deductions?.lopDeduction}`);
  console.log(`    totalDeductions: ${e2eSlip?.deductions?.totalDeductions}`);
  console.log(`    netSalary:       ${e2eSlip?.netSalary}`);
  console.log(`    workingDays:     ${e2eSlip?.attendance?.workingDays}`);
  console.log(`    lopDays:         ${e2eSlip?.attendance?.lopDays}`);
  console.log(`    payableDays:     ${e2eSlip?.attendance?.payableDays}`);

  console.log('\n  PDF files saved:');
  fs.readdirSync(tmpDir).forEach(f => {
    const fp = path.join(tmpDir, f);
    console.log(`    ${f} — ${fs.statSync(fp).size} bytes`);
  });

  console.log('\n=== All Tests Complete ===');
  await pool.end();
}

main().catch(async (e) => {
  console.error('\n💥 Uncaught error:', e.message, e.stack);
  await pool.end();
});
