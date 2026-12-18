const puppeteer = require('puppeteer');
const settingsService = require('../settings/settings.service');
const pdfHelper = require('../../utils/pdfHelper');
const db = require('../../config/database');

exports.generate = async (employeeId, year) => {
  const startYear = parseInt(year);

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

  let rows = [];
  try {
    const res = await db.query(
      `SELECT ec.*, c.name as category_name FROM expense_claims ec
       LEFT JOIN expense_categories c ON ec.category_id = c.id
       WHERE ec.employee_id = $1 
         AND EXTRACT(YEAR FROM ec.expense_date) = $2
       ORDER BY ec.expense_date ASC`,
      [employeeId, startYear]
    );
    rows = res.rows;
  } catch (err) {
    console.log('Expense claims query failed (table may be missing):', err.message);
  }

  let totalClaimed = 0;
  let totalApproved = 0;
  let tableRows = '';

  if (rows.length === 0) {
    tableRows = `<tr><td colspan="5" class="no-data">No reimbursement claims found for ${startYear}.</td></tr>`;
  } else {
    rows.forEach(r => {
      const amount = parseFloat(r.amount_claimed || 0);
      totalClaimed += amount;
      if (r.status && r.status.toLowerCase() === 'approved') totalApproved += amount;

      const statusClass = {
        'approved': 'approved',
        'rejected': 'rejected',
        'pending': 'pending',
      }[r.status?.toLowerCase()] || 'pending';

      tableRows += `<tr>
        <td>${new Date(r.expense_date).toLocaleDateString('en-IN')}</td>
        <td>${r.title || r.category_name || 'Expense'}</td>
        <td>${r.description || '—'}</td>
        <td>₹ ${amount.toFixed(2)}</td>
        <td><span class="badge ${statusClass}">${r.status || 'Pending'}</span></td>
      </tr>`;
    });
  }

  const contentHtml = `
    <style>
      .summary-cards {
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 16px;
        margin-bottom: 28px;
      }
      .card {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 10px;
        padding: 16px 18px;
      }
      .card .label { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 600; margin-bottom: 6px; }
      .card .value { font-size: 20px; font-weight: 700; color: #0f172a; }
      .card.green .value { color: #15803d; }
      .data-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 13px;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        overflow: hidden;
      }
      .data-table th, .data-table td {
        padding: 11px 15px;
        text-align: left;
        border-bottom: 1px solid #e2e8f0;
      }
      .data-table th {
        background-color: #f1f5f9;
        color: #475569;
        font-weight: 600;
        text-transform: uppercase;
        font-size: 11px;
      }
      .data-table tbody tr:last-child td { border-bottom: none; }
      .data-table tfoot td {
        background-color: #f8fafc;
        border-top: 2px solid #cbd5e1;
        font-weight: 700;
        font-size: 13px;
      }
      .badge {
        display: inline-block;
        padding: 3px 10px;
        border-radius: 20px;
        font-size: 11px;
        font-weight: 600;
      }
      .badge.approved { background: #dcfce7; color: #166534; }
      .badge.rejected { background: #fee2e2; color: #991b1b; }
      .badge.pending  { background: #fef9c3; color: #854d0e; }
      .highlight { font-weight: 600; color: #15803d; }
      .no-data { text-align: center; color: #64748b; font-style: italic; padding: 30px !important; }
      .footer-box { margin-top: 16px; border-top: 1.5px solid #e2e8f0; padding-top: 10px; font-size: 10px; color: #334155; line-height: 1.6; page-break-inside: avoid; }
    </style>
    
    <div style="text-align:center; font-size: 10px; color: #0369a1; margin-bottom: 16px; font-weight: 500; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0;">
      <strong>Employee Name:</strong> ${employeeName} &nbsp;|&nbsp; 
      <strong>Employee Code:</strong> ${emp.employee_code || 'N/A'} &nbsp;|&nbsp; 
      <strong>Department:</strong> ${emp.department_name || 'N/A'} &nbsp;|&nbsp; <strong>PAN:</strong> ${emp.pan_number || 'N/A'} &nbsp;|&nbsp; 
      <strong>Date:</strong> ${new Date().toLocaleDateString('en-IN')}
    </div>

    <div class="summary-cards">
      <div class="card">
        <div class="label">Total Claims</div>
        <div class="value">${rows.length}</div>
      </div>
      <div class="card">
        <div class="label">Total Amount Claimed</div>
        <div class="value">₹ ${totalClaimed.toFixed(2)}</div>
      </div>
      <div class="card green">
        <div class="label">Total Approved</div>
        <div class="value">₹ ${totalApproved.toFixed(2)}</div>
      </div>
    </div>

    <table class="data-table">
      <thead>
        <tr>
          <th>Date</th>
          <th>Type / Title</th>
          <th>Description</th>
          <th>Amount (₹)</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        ${tableRows}
      </tbody>
      ${rows.length > 0 ? `
      <tfoot>
        <tr>
          <td colspan="3">Total Claimed</td>
          <td colspan="2" class="highlight">₹ ${totalClaimed.toFixed(2)}</td>
        </tr>
      </tfoot>` : ''}
    </table>

    `;
  
  const html = pdfHelper.wrapHtml(emp.company_name || 'Company Name', contentHtml, 'REIMBURSEMENT STATEMENT', `Year: ${startYear}`, emp.company_logo);

  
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
