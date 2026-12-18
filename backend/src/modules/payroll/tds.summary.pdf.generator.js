const puppeteer = require('puppeteer');
const settingsService = require('../settings/settings.service');
const pdfHelper = require('../../utils/pdfHelper');
const db = require('../../config/database');

exports.generate = async (employeeId, year) => {
  const startMonth = 4;
  const startYear = parseInt(year);
  const endMonth = 3;
  const endYear = startYear + 1;

  // Fetch employee and company info
  const { rows: empRows } = await db.query(
    `SELECT e.first_name, e.last_name, e.employee_code, e.pan_number, 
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

  // Fetch payslips for the financial year
  const { rows } = await db.query(
    `SELECT p.deductions_snapshot, p.gross_salary, pr.pay_month, pr.pay_year
     FROM payslips p
     JOIN payroll_runs pr ON p.payroll_run_id = pr.id
     WHERE p.employee_id = $1
       AND p.deleted_at IS NULL
       AND (p.is_shared = true OR pr.status = 'finalized')
       AND (
         (pr.pay_year = $2 AND pr.pay_month >= $3) OR
         (pr.pay_year = $4 AND pr.pay_month <= $5)
       )
     ORDER BY pr.pay_year ASC, pr.pay_month ASC`,
    [employeeId, startYear, startMonth, endYear, endMonth]
  );

  const monthNames = ['April','May','June','July','August','September','October','November','December','January','February','March'];
  const monthMap = { 4:'April',5:'May',6:'June',7:'July',8:'August',9:'September',10:'October',11:'November',12:'December',1:'January',2:'February',3:'March' };
  const quarters = {
    'Q1 (Apr–Jun)': { months: [4,5,6], gross: 0, tds: 0 },
    'Q2 (Jul–Sep)': { months: [7,8,9], gross: 0, tds: 0 },
    'Q3 (Oct–Dec)': { months: [10,11,12], gross: 0, tds: 0 },
    'Q4 (Jan–Mar)': { months: [1,2,3], gross: 0, tds: 0 },
  };

  let totalGross = 0, totalTDS = 0;
  const monthWise = {};
  monthNames.forEach(m => monthWise[m] = { gross: 0, tds: 0 });

  rows.forEach(r => {
    const gross = parseFloat(r.gross_salary || 0);
    const snap = r.deductions_snapshot || {};
    const tds = parseFloat(snap.tds || 0);
    const mName = monthMap[r.pay_month];
    totalGross += gross;
    totalTDS += tds;
    if (mName) {
      monthWise[mName].gross += gross;
      monthWise[mName].tds += tds;
    }
    Object.keys(quarters).forEach(q => {
      if (quarters[q].months.includes(r.pay_month)) {
        quarters[q].gross += gross;
        quarters[q].tds += tds;
      }
    });
  });

  const fmt = (val) => {
    const num = parseFloat(val || 0);
    return '₹ ' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const quarterRows = Object.entries(quarters).map(([q, data], i) => `
    <tr class="${i % 2 === 0 ? '' : 'alt'}">
      <td>${q}</td>
      <td class="amount">${fmt(data.gross)}</td>
      <td class="amount tds-col">${fmt(data.tds)}</td>
    </tr>
  `).join('');

  const monthRows = monthNames.map((m, i) => `
    <tr class="${i % 2 === 0 ? '' : 'alt'}">
      <td>${m}</td>
      <td class="amount">${fmt(monthWise[m].gross)}</td>
      <td class="amount tds-col">${fmt(monthWise[m].tds)}</td>
    </tr>
  `).join('');

  
  const contentHtml = `
    <style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
  
  * { box-sizing: border-box; }
  body { font-family: 'Inter', sans-serif; }

  .emp-box {
    display: grid; grid-template-columns: repeat(3, 1fr);
    gap: 8px; background: #f8fafc; border: 1px solid #e2e8f0;
    border-radius: 8px; padding: 14px 18px; margin-bottom: 22px;
  }
  .emp-box .field { font-size: 12px; }
  .emp-box .field span { color: #64748b; }
  .emp-box .field strong { color: #0f172a; }

  .summary-cards {
    display: grid; grid-template-columns: repeat(3, 1fr);
    gap: 14px; margin-bottom: 26px;
  }
  .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 18px; }
  .card .lbl { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 600; margin-bottom: 6px; }
  .card .val { font-size: 20px; font-weight: 700; color: #0f172a; }
  .card.blue  { border-color: #bfdbfe; background: #eff6ff; } .card.blue .val { color: #1e40af; }
  .card.green { border-color: #bbf7d0; background: #f0fdf4; } .card.green .val { color: #15803d; }
  .card.orange{ border-color: #fed7aa; background: #fff7ed; } .card.orange .val { color: #c2410c; }

  .section { margin-bottom: 22px; }
  .section-title {
    background: #1e40af; color: #fff; font-weight: 700;
    font-size: 11px; text-transform: uppercase;
    padding: 8px 14px; border-radius: 6px 6px 0 0; letter-spacing: 0.5px;
  }
  table { width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; border-top: none; }
  td, th { padding: 9px 14px; border-bottom: 1px solid #e2e8f0; }
  tr:last-child td { border-bottom: none; }
  tr.alt td { background: #f8fafc; }
  .summary-cards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-bottom: 16px; }
  .card { padding: 12px; border-radius: 6px; border: 1px solid #e2e8f0; text-align: center; }
  .card.blue { background: #eff6ff; border-color: #bfdbfe; }
  .card.orange { background: #fff7ed; border-color: #fed7aa; }
  .card.green { background: #f0fdf4; border-color: #bbf7d0; }
  .card .lbl { font-size: 10px; color: #64748b; text-transform: uppercase; margin-bottom: 4px; }
  .card .val { font-size: 16px; font-weight: bold; }
  .card.blue .val { color: #1e3a8a; }
  .card.orange .val { color: #c2410c; }
  .card.green .val { color: #15803d; }

  .cert-box {
    border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px;
    margin-bottom: 16px; background: #f8fafc;
  }
  .cert-box h4 { color: #1e40af; font-size: 13px; margin-bottom: 8px; }
  .cert-box p { font-size: 12px; color: #475569; line-height: 1.6; }
  .cert-box strong { color: #0f172a; }

  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }

  .footer-box {
    margin-top: 16px;
    border-top: 1.5px solid #e2e8f0;
    padding-top: 10px;
    font-size: 10px;
    color: #334155;
    line-height: 1.6;
    page-break-inside: avoid;
  }
  tr.total-row td { background: #dbeafe; font-weight: 700; color: #1e40af; font-size: 13px; border-bottom: none; }
  td.amount { text-align: right; }
  td.tds-col { color: #b91c1c; font-weight: 500; }
  tr.total-row td.tds-col { color: #1e40af; }
  th { background: #f1f5f9; color: #475569; font-weight: 600; font-size: 11px; text-transform: uppercase; }
  th.amount { text-align: right; }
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
  <div class="card orange">
    <div class="lbl">Total TDS Deducted</div>
    <div class="val">${fmt(totalTDS)}</div>
  </div>
  <div class="card green">
    <div class="lbl">Net Salary Paid</div>
    <div class="val">${fmt(totalGross - totalTDS)}</div>
  </div>
</div>

<!-- CERTIFICATION STATEMENT -->
<div class="cert-box">
  <h4>📋 Certification of TDS Deduction</h4>
  <p>
    This is to certify that <strong>${employeeName}</strong> (PAN: <strong>${emp.pan_number || 'N/A'}</strong>),
    employed with <strong>${(typeof emp !== 'undefined' ? emp.company_name : '') || 'the Company'}</strong>, has had a total Tax Deducted at Source (TDS)
    of <strong>${fmt(totalTDS)}</strong> deducted from their salary during the Financial Year
    <strong>${startYear}–${endYear}</strong>. The total gross salary paid amounted to <strong>${fmt(totalGross)}</strong>.
    This certificate is issued for the purpose of filing Income Tax Returns and tax reconciliation.
  </p>
</div>

<!-- Quarter + Month tables side by side -->
<div class="two-col">
  <!-- QUARTER-WISE -->
  <div class="section" style="margin-bottom:0">
    <div class="section-title">Quarter-Wise TDS Summary</div>
    <table>
      <thead><tr><th>Quarter</th><th class="amount">Salary Paid</th><th class="amount">TDS Deducted</th></tr></thead>
      <tbody>
        ${quarterRows}
        <tr class="total-row">
          <td>TOTAL</td>
          <td class="amount">${fmt(totalGross)}</td>
          <td class="amount tds-col">${fmt(totalTDS)}</td>
        </tr>
      </tbody>
    </table>
  </div>

  <!-- MONTH-WISE -->
  <div class="section" style="margin-bottom:0">
    <div class="section-title">Month-Wise TDS Breakup</div>
    <table>
      <thead><tr><th>Month</th><th class="amount">Salary</th><th class="amount">TDS</th></tr></thead>
      <tbody>
        ${monthRows}
        <tr class="total-row">
          <td>TOTAL</td>
          <td class="amount">${fmt(totalGross)}</td>
          <td class="amount tds-col">${fmt(totalTDS)}</td>
        </tr>
      </tbody>
    </table>
  </div>
</div>

  </div>
</div>
`;
  const html = pdfHelper.wrapHtml((typeof emp !== 'undefined' ? emp.company_name : '') || 'Company Name', contentHtml, 'TDS DEDUCTION CERTIFICATE — ANNUAL SUMMARY', `Financial Year: ${startYear}-${endYear}  |  Assessment Year: ${startYear + 1}-${endYear + 1}`, emp.company_logo);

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
  const pdfBuffer = await page.pdf({ 
    format: 'A4', 
    printBackground: true, 
    displayHeaderFooter: true,
    headerTemplate: '<span></span>',
    footerTemplate: footerHtml,
    margin: { top: '8mm', bottom: '25mm', left: '8mm', right: '8mm' } 
  });
  await browser.close();
  return pdfBuffer;
};
