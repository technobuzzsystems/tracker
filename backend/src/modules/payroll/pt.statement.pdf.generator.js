const puppeteer = require('puppeteer');
const db = require('../../config/database');
const settingsService = require('../settings/settings.service');
const pdfHelper = require('../../utils/pdfHelper');

exports.generate = async (employeeId, year) => {
  const startYear = parseInt(year);
  const endYear = startYear + 1;

  const { rows: empRows } = await db.query(
    `SELECT e.first_name, e.last_name, e.employee_code, e.pan_number, 
            e.contact_number, c.name as company_name, c.logo_url as company_logo, c.pan_no as company_pan, c.tan_no as company_tan, c.address as company_address,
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

  let totalGross = 0, totalPT = 0;
  const monthData = {};
  monthNames.forEach(m => monthData[m] = { gross: 0, pt: 0, payYear: '' });

  rows.forEach(r => {
    const gross = parseFloat(r.gross_salary || 0);
    const snap = r.deductions_snapshot || {};
    const pt = parseFloat(snap.professionalTax || snap.pt || 0);
    const mName = monthMap[r.pay_month];
    totalGross += gross;
    totalPT += pt;
    if (mName) {
      monthData[mName].gross += gross;
      monthData[mName].pt += pt;
      monthData[mName].payYear = r.pay_year;
    }
  });

  const fmt = (val) => {
    const num = parseFloat(val || 0);
    return '₹ ' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  };

  const monthRows = monthNames.map((m, i) => {
    const d = monthData[m];
    const ptApplicable = d.gross > 0;
    return `
      <tr class="${i % 2 === 0 ? '' : 'alt'}">
        <td>${m}</td>
        <td class="amount">${ptApplicable ? fmt(d.gross) : '—'}</td>
        <td class="amount pt-col">${ptApplicable ? fmt(d.pt) : '—'}</td>
        <td class="center">
          ${ptApplicable 
            ? (d.pt > 0 
                ? '<span class="badge green">Deducted</span>' 
                : '<span class="badge gray">Exempt</span>')
            : '<span class="badge gray">No Salary</span>'}
        </td>
      </tr>
    `;
  }).join('');

  const ptSlabNote = `Professional Tax is levied by the State Government. The deduction is based on the applicable monthly gross salary slab as per the state PT schedule.`;

  const contentHtml = `
<style>
  .summary-cards {
    display: grid; grid-template-columns: repeat(3, 1fr);
    gap: 14px; margin-bottom: 26px;
  }
  .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px 18px; }
  .card .lbl { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 600; margin-bottom: 6px; }
  .card .val { font-size: 20px; font-weight: 700; color: #0f172a; }
  .card.purple { border-color: #ddd6fe; background: #faf5ff; } .card.purple .val { color: #7c3aed; }
  .card.blue   { border-color: #bfdbfe; background: #eff6ff; } .card.blue .val   { color: #1e40af; }
  .card.green  { border-color: #bbf7d0; background: #f0fdf4; } .card.green .val  { color: #15803d; }

  .section { margin-bottom: 22px; }
  .section-title {
    background: #7c3aed; color: #fff; font-weight: 700;
    font-size: 11px; text-transform: uppercase;
    padding: 8px 14px; border-radius: 6px 6px 0 0; letter-spacing: 0.5px;
  }
  table { width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; border-top: none; }
  td, th { padding: 9px 14px; border-bottom: 1px solid #e2e8f0; }
  tr:last-child td { border-bottom: none; }
  tr.alt td { background: #f8fafc; }
  tr.total-row td { background: #ede9fe; font-weight: 700; color: #7c3aed; border-bottom: none; }
  td.amount { text-align: right; }
  td.pt-col { color: #7c3aed; font-weight: 600; text-align: right; }
  tr.total-row td.pt-col { color: #7c3aed; }
  td.center { text-align: center; }
  th { background: #f1f5f9; color: #475569; font-weight: 600; font-size: 11px; text-transform: uppercase; }
  th.amount, th.center { text-align: right; }
  th.center { text-align: center; }

  .badge { display: inline-block; padding: 2px 10px; border-radius: 20px; font-size: 10px; font-weight: 600; }
  .badge.green  { background: #dcfce7; color: #166534; }
  .badge.gray   { background: #f1f5f9; color: #475569; }

  .note-box {
    background: #faf5ff; border: 1px solid #ddd6fe; border-radius: 6px;
    padding: 12px 16px; margin-bottom: 22px; font-size: 11px; color: #5b21b6;
  }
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
  <div class="card purple">
    <div class="lbl">Total PT Deducted</div>
    <div class="val">${fmt(totalPT)}</div>
  </div>
  <div class="card green">
    <div class="lbl">Months with PT Deducted</div>
    <div class="val">${rows.filter(r => parseFloat((r.deductions_snapshot || {}).professionalTax || 0) > 0).length} / ${rows.length}</div>
  </div>
</div>

<div class="note-box">
  ℹ️ ${ptSlabNote}
</div>

<div class="section">
  <div class="section-title">Month-Wise Professional Tax Deduction</div>
  <table>
    <thead>
      <tr>
        <th>Month</th>
        <th class="amount">Gross Salary</th>
        <th class="amount">PT Deducted</th>
        <th class="center">Status</th>
      </tr>
    </thead>
    <tbody>
      ${monthRows}
      <tr class="total-row">
        <td>TOTAL</td>
        <td class="amount">${fmt(totalGross)}</td>
        <td class="pt-col">${fmt(totalPT)}</td>
        <td></td>
      </tr>
    </tbody>
  </table>
</div>

`;
  const html = pdfHelper.wrapHtml(emp.company_name || 'Company Name', contentHtml, 'PROFESSIONAL TAX (PT) STATEMENT', `Financial Year: ${startYear}–${endYear}  |  Generated: ${new Date().toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'})}`, emp.company_logo);

  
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
