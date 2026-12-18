const puppeteer = require('puppeteer');
const db = require('../../config/database');
const settingsService = require('../settings/settings.service');
const pdfHelper = require('../../utils/pdfHelper');

exports.generate = async (employeeId, year) => {
  const startYear = parseInt(year);
  const endYear = startYear + 1;

  const { rows: empRows } = await db.query(
    `SELECT e.first_name, e.last_name, e.employee_code, e.pan_number, 
            e.esi_number, e.contact_number, e.date_of_birth,
            c.name as company_name, c.logo_url as company_logo, c.pan_no as company_pan, c.tan_no as company_tan, c.address as company_address,
            d.name as department_name
     FROM employees e
     JOIN companies c ON e.company_id = c.id
     LEFT JOIN departments d ON e.department_id = d.id
     WHERE e.id = $1`,
    [employeeId]
  );
  const emp = empRows[0] || {};
  const company = await settingsService.getCompanySettings(emp.company_id);
  const employeeName = `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || 'Employee';

  const { rows } = await db.query(
    `SELECT p.deductions_snapshot, p.gross_salary, p.net_salary, pr.pay_month, pr.pay_year
     FROM payslips p
     JOIN payroll_runs pr ON p.payroll_run_id = pr.id
     WHERE p.employee_id = $1
       AND p.deleted_at IS NULL
       AND (p.is_shared = true OR pr.status = 'finalized')
       AND (
         (pr.pay_year = $2 AND pr.pay_month >= 4) OR
         (pr.pay_year = $3 AND pr.pay_month <= 3)
       )
     ORDER BY pr.pay_year ASC, pr.pay_month ASC`,
    [employeeId, startYear, endYear]
  );

  const monthNames = ['April','May','June','July','August','September','October','November','December','January','February','March'];
  const monthMap = { 4:'April',5:'May',6:'June',7:'July',8:'August',9:'September',10:'October',11:'November',12:'December',1:'January',2:'February',3:'March' };

  let totalGross = 0, totalEmployeeESI = 0, totalEmployerESI = 0;
  const monthData = {};
  monthNames.forEach(m => monthData[m] = { gross: 0, employeeESI: 0, employerESI: 0 });

  rows.forEach(r => {
    const gross = parseFloat(r.gross_salary || 0);
    const snap = r.deductions_snapshot || {};
    const employeeESI = parseFloat(snap.esi || snap.esic || 0);
    const employerESI = employeeESI > 0
      ? parseFloat((employeeESI / 0.75 * 3.25).toFixed(2))
      : 0;
    const mName = monthMap[r.pay_month];
    totalGross += gross;
    totalEmployeeESI += employeeESI;
    totalEmployerESI += employerESI;
    if (mName) {
      monthData[mName].gross += gross;
      monthData[mName].employeeESI += employeeESI;
      monthData[mName].employerESI += employerESI;
    }
  });

  const totalESI = totalEmployeeESI + totalEmployerESI;

  const fmt = (val) => {
    const num = parseFloat(val || 0);
    return '₹ ' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const monthRows = monthNames.map((m, i) => {
    const d = monthData[m];
    let statusBadge = '';
    if (d.gross === 0) {
      statusBadge = '<span class="badge gray">No Salary</span>';
    } else if (d.employeeESI > 0) {
      statusBadge = '<span class="badge green">Deducted</span>';
    } else if (d.gross > 21000) {
      statusBadge = '<span class="badge orange">Exempt (&gt;₹21K)</span>';
    } else {
      statusBadge = '<span class="badge gray">Nil</span>';
    }
    return `
      <tr class="${i % 2 === 0 ? '' : 'alt'}">
        <td>${m}</td>
        <td class="amount">${d.gross > 0 ? fmt(d.gross) : '—'}</td>
        <td class="amount esi-col">${d.gross > 0 ? fmt(d.employeeESI) : '—'}</td>
        <td class="amount">${d.gross > 0 ? fmt(d.employerESI) : '—'}</td>
        <td class="amount total-col">${d.gross > 0 ? fmt(d.employeeESI + d.employerESI) : '—'}</td>
        <td class="center">${statusBadge}</td>
      </tr>
    `;
  }).join('');

  const contentHtml = `
<style>
  .summary-cards {
    display: grid; grid-template-columns: repeat(4, 1fr);
    gap: 12px; margin-bottom: 22px;
  }
  .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
  .card .lbl { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 600; margin-bottom: 6px; }
  .card .val { font-size: 18px; font-weight: 700; color: #0f172a; }
  .card.blue   { border-color: #bae6fd; background: #f0f9ff; } .card.blue .val   { color: #0369a1; }
  .card.teal   { border-color: #99f6e4; background: #f0fdfa; } .card.teal .val   { color: #0f766e; }
  .card.indigo { border-color: #c7d2fe; background: #eef2ff; } .card.indigo .val { color: #4338ca; }
  .card.green  { border-color: #bbf7d0; background: #f0fdf4; } .card.green .val  { color: #15803d; }

  .section { margin-bottom: 22px; }
  .section-title {
    background: #0369a1; color: #fff; font-weight: 700;
    font-size: 11px; text-transform: uppercase;
    padding: 8px 14px; border-radius: 6px 6px 0 0; letter-spacing: 0.5px;
  }
  table { width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; border-top: none; }
  td, th { padding: 8px 12px; border-bottom: 1px solid #e2e8f0; font-size: 12px; }
  tr:last-child td { border-bottom: none; }
  tr.alt td { background: #f8fafc; }
  tr.total-row td { background: #e0f2fe; font-weight: 700; color: #0369a1; border-bottom: none; }
  td.amount { text-align: right; }
  td.esi-col { color: #0369a1; font-weight: 600; text-align: right; }
  td.total-col { color: #0f766e; font-weight: 600; text-align: right; }
  td.center { text-align: center; }
  th { background: #f1f5f9; color: #475569; font-weight: 600; font-size: 11px; text-transform: uppercase; text-align: left; }
  th.right { text-align: right; }
  th.center { text-align: center; }

  .badge { display: inline-block; padding: 2px 9px; border-radius: 20px; font-size: 10px; font-weight: 600; }
  .badge.green  { background: #dcfce7; color: #166534; }
  .badge.gray   { background: #f1f5f9; color: #475569; }
  .badge.orange { background: #fef3c7; color: #92400e; }

  .info-box {
    background: #f0f9ff; border: 1px solid #bae6fd; border-radius: 6px;
    padding: 14px 18px; margin-bottom: 22px; font-size: 12px;
  }
  .info-box h4 { color: #0369a1; margin-bottom: 8px; font-size: 13px; }
  .info-box table { border: none; }
  .info-box th, .info-box td { border: none; padding: 4px 10px; background: transparent !important; font-size: 12px; }
  .info-box tr { background: transparent !important; }

  .footer-box { margin-top: 16px; border-top: 1.5px solid #e2e8f0; padding-top: 10px; font-size: 10px; color: #334155; line-height: 1.6; page-break-inside: avoid; }
</style>

<div style="text-align:center; font-size: 10px; color: #0369a1; margin-bottom: 16px; font-weight: 500; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0;">
  <strong>Employee Name:</strong> ${employeeName} &nbsp;|&nbsp; 
  <strong>Employee Code:</strong> ${emp.employee_code || 'N/A'} &nbsp;|&nbsp; 
  <strong>Department:</strong> ${emp.department_name || 'N/A'} &nbsp;|&nbsp; <strong>PAN:</strong> ${emp.pan_number || 'N/A'} &nbsp;|&nbsp; 
  <strong>Date:</strong> ${new Date().toLocaleDateString('en-IN')}
</div>

<div class="summary-cards">
  <div class="card blue">
    <div class="lbl">Total Gross Salary</div>
    <div class="val">${fmt(totalGross)}</div>
  </div>
  <div class="card teal">
    <div class="lbl">Employee ESIC (0.75%)</div>
    <div class="val">${fmt(totalEmployeeESI)}</div>
  </div>
  <div class="card indigo">
    <div class="lbl">Employer ESIC (3.25%)</div>
    <div class="val">${fmt(totalEmployerESI)}</div>
  </div>
  <div class="card green">
    <div class="lbl">Total ESIC Contribution</div>
    <div class="val">${fmt(totalESI)}</div>
  </div>
</div>

<!-- ESIC Rate Info -->
<div class="info-box">
  <h4>📋 ESIC Contribution Rates (w.e.f. 01-Jul-2019)</h4>
  <table>
    <tr>
      <th>Contribution</th><th>Rate</th><th>Eligibility</th><th>Ceiling</th>
    </tr>
    <tr>
      <td>Employee</td><td><strong>0.75%</strong> of Gross Wages</td><td>Gross wages ≤ ₹21,000/month</td><td>Max ₹157.50/month</td>
    </tr>
    <tr class="alt">
      <td>Employer</td><td><strong>3.25%</strong> of Gross Wages</td><td>Gross wages ≤ ₹21,000/month</td><td>Max ₹682.50/month</td>
    </tr>
  </table>
</div>

<!-- Month-Wise Table -->
<div class="section">
  <div class="section-title">Month-Wise ESIC Contribution Detail</div>
  <table>
    <thead>
      <tr>
        <th>Month</th>
        <th class="right">Gross Salary</th>
        <th class="right">Employee (0.75%)</th>
        <th class="right">Employer (3.25%)</th>
        <th class="right">Total</th>
        <th class="center">Status</th>
      </tr>
    </thead>
    <tbody>
      ${monthRows}
      <tr class="total-row">
        <td>TOTAL</td>
        <td class="amount">${fmt(totalGross)}</td>
        <td class="esi-col">${fmt(totalEmployeeESI)}</td>
        <td class="amount">${fmt(totalEmployerESI)}</td>
        <td class="total-col">${fmt(totalESI)}</td>
        <td></td>
      </tr>
    </tbody>
  </table>
</div>

`;

  const html = pdfHelper.wrapHtml(emp.company_name || 'Company Name', contentHtml, 'EMPLOYEE STATE INSURANCE (ESIC) STATEMENT', `Financial Year: ${startYear}-${endYear}  |  Generated: ${new Date().toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'})}`, emp.company_logo);

  
  const footerHtml = `
    <div style="width: 100%; font-family: system-ui, -apple-system, sans-serif; font-size: 8px; color: #475569; margin: 0 20px; padding-top: 10px; border-top: 1.5px solid #cbd5e1; display: flex; justify-content: space-between;">
      <div style="width: 70%; text-align: left; line-height: 1.5;">
        <div style="font-weight: 700; color: #0f172a; font-size: 9px; margin-bottom: 2px;">${company.name || company.company_name || (typeof emp !== 'undefined' ? emp.company_name : '') || 'Company Name'}</div>
        <div>${(company.address || company.company_address || (typeof emp !== 'undefined' ? emp.company_address : '') || '').replace(/[\r\nÐ]+/g, ', ')}</div>
        <div style="margin-top: 2px;">
          PAN: <strong style="color:#0f172a;">${company.pan_no || company.company_pan || (typeof emp !== 'undefined' ? emp.company_pan : '') || 'N/A'}</strong> &nbsp;|&nbsp; 
          TAN: <strong style="color:#0f172a;">${company.tan_no || company.company_tan || (typeof emp !== 'undefined' ? emp.company_tan : '') || 'N/A'}</strong> &nbsp;|&nbsp; 
          Email: ${company.email || company.company_email || 'N/A'} &nbsp;|&nbsp; 
          Phone: ${company.phone || company.company_phone || 'N/A'}
        </div>
      </div>
      <div style="width: 30%; text-align: right; line-height: 1.5;">
        <div style="color: #94a3b8; font-size: 7px; margin-bottom: 4px;">This is a computer-generated document and does not require a physical signature.</div>
        <div style="font-weight: 600;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>
      </div>
    </div>
  `;

  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--allow-file-access-from-files', '--disable-dev-shm-usage', '--disable-gpu'] });
  const page = await browser.newPage();
    const _tmpPath = require('path').join(require('os').tmpdir(), 'pdf-' + Date.now() + '-' + Math.random().toString(36).substring(7) + '.html');
  require('fs').writeFileSync(_tmpPath, html);
  await page.goto(require('url').pathToFileURL(_tmpPath).href, { waitUntil: 'networkidle0' });
  const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true, margin: { top: '20mm', bottom: '25mm', left: '20mm', right: '20mm' }, displayHeaderFooter: true, footerTemplate: footerHtml, headerTemplate: '<div></div>' });
  await browser.close();
  return pdfBuffer;
};
