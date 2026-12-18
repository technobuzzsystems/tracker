const puppeteer = require('puppeteer');
const settingsService = require('../settings/settings.service');
const db = require('../../config/database');
const pdfHelper = require('../../utils/pdfHelper');

exports.generate = async (employeeId, year) => {
  const startMonth = 4;
  const startYear = parseInt(year);
  const endMonth = 3;
  const endYear = startYear + 1;

  // Fetch employee and company info
  const { rows: empRows } = await db.query(
    `SELECT e.first_name, e.last_name, e.employee_code, e.pan_number, c.name as company_name, c.logo_url as company_logo, 
            c.pan_no as company_pan, c.tan_no as company_tan, c.address as company_address, d.name as department_name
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
    `SELECT p.*, pr.pay_month, pr.pay_year 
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

  let totalGross = 0;
  let totalDeductions = 0;
  let totalNet = 0;

  let tableRows = '';
  if (rows.length === 0) {
    tableRows = `<tr><td colspan="4" class="no-data">No salary data found for this financial year.</td></tr>`;
  } else {
    rows.forEach(r => {
      const gross = parseFloat(r.gross_salary || 0);
      const deductions = parseFloat(r.total_deductions || 0);
      const net = parseFloat(r.net_salary || 0);
      totalGross += gross;
      totalDeductions += deductions;
      totalNet += net;
      
      const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const monthStr = monthNames[r.pay_month - 1];

      tableRows += `<tr>
        <td>${monthStr} ${r.pay_year}</td>
        <td>₹ ${gross.toFixed(2)}</td>
        <td>₹ ${deductions.toFixed(2)}</td>
        <td class="highlight">₹ ${net.toFixed(2)}</td>
      </tr>`;
    });
  }

  const contentHtml = `
    <style>
      .data-table { width: 100%; border-collapse: collapse; font-size: 13px; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.05); border: 1px solid #e2e8f0; margin-bottom: 30px; }
      .data-table th, .data-table td { padding: 12px 15px; text-align: left; border-bottom: 1px solid #e2e8f0; }
      .data-table th { background-color: #f8fafc; color: #475569; font-weight: 600; text-transform: uppercase; font-size: 11px; }
      .data-table tbody tr:hover { background-color: #f1f5f9; }
      .data-table tfoot td { background-color: #f8fafc; border-top: 2px solid #cbd5e1; font-weight: bold; font-size: 14px; color: #0f172a; }
      .highlight { font-weight: 600; color: #0f172a; }
      .no-data { text-align: center; color: #64748b; font-style: italic; padding: 30px !important; }
      .footer-box { margin-top: 16px; border-top: 1.5px solid #e2e8f0; padding-top: 10px; font-size: 10px; color: #334155; line-height: 1.6; page-break-inside: avoid; }
    </style>
    
    <div style="text-align:center; font-size: 10px; color: #0369a1; margin-bottom: 16px; font-weight: 500; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0;">
      <strong>Employee Name:</strong> ${employeeName} &nbsp;|&nbsp; 
      <strong>Employee Code:</strong> ${emp.employee_code || 'N/A'} &nbsp;|&nbsp; 
      <strong>Department:</strong> ${emp.department_name || 'N/A'} &nbsp;|&nbsp; <strong>PAN:</strong> ${emp.pan_number || 'N/A'} &nbsp;|&nbsp; 
      <strong>Date:</strong> ${new Date().toLocaleDateString('en-IN')}
    </div>

    <table class="data-table">
      <thead>
        <tr>
          <th>Month/Year</th>
          <th>Gross Salary</th>
          <th>Total Deductions</th>
          <th>Net Salary</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
      </tbody>
      ${rows.length > 0 ? `
      <tfoot>
        <tr>
          <td>Total</td>
          <td>₹ ${totalGross.toFixed(2)}</td>
          <td>₹ ${totalDeductions.toFixed(2)}</td>
          <td class="highlight">₹ ${totalNet.toFixed(2)}</td>
        </tr>
      </tfoot>
      ` : ''}
    </table>

    `;

  const html = pdfHelper.wrapHtml(emp.company_name || 'Company Name', contentHtml, 'ANNUAL SALARY STATEMENT', `Financial Year: April ${startYear} to March ${endYear}`, emp.company_logo);

  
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
