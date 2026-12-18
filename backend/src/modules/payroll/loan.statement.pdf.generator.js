const puppeteer = require('puppeteer');
const settingsService = require('../settings/settings.service');
const pdfHelper = require('../../utils/pdfHelper');
const db = require('../../config/database');

exports.generate = async (employeeId, year) => {
  const startYear = parseInt(year);

  // Fetch employee and company info for the header
  const { rows: empRows } = await db.query(
    `SELECT e.first_name, e.last_name, e.employee_code, e.pan_number, 
            c.name as company_name, c.logo_url as company_logo, c.pan_no as company_pan, c.tan_no as company_tan, c.address as company_address, d.name as department_name
     FROM employees e
     JOIN companies c ON e.company_id = c.id
     LEFT JOIN departments d ON e.department_id = d.id
     WHERE e.id = $1`,
    [employeeId]
  );
  const emp = empRows[0] || {};
  const company = await settingsService.getCompanySettings(emp.company_id);
  const employeeName = `${emp.first_name || ''} ${emp.last_name || ''}`.trim() || 'Employee';

  const { rows: loans } = await db.query(
    `SELECT l.*, lt.name as loan_type_name 
     FROM loans l
     LEFT JOIN loan_types lt ON l.loan_type_id = lt.id
     WHERE l.employee_id = $1 AND EXTRACT(YEAR FROM l.created_at) = $2
     ORDER BY l.created_at DESC`,
    [employeeId, startYear]
  );

  let loanRows = '';
  if (loans.length === 0) {
    loanRows = `<div class="no-data">No loans found for the year ${startYear}.</div>`;
  } else {
    for (const loan of loans) {
      const { rows: repayments } = await db.query(
        `SELECT * FROM loan_repayments WHERE loan_id = $1 ORDER BY repayment_date ASC`,
        [loan.id]
      );
      
      let repaymentTable = '';
      if (repayments.length > 0) {
        let totalPaid = 0;
        repaymentTable = `
          <table class="repayment-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Repayment Type</th>
                <th>Amount Paid (₹)</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${repayments.map(rp => {
                totalPaid += parseFloat(rp.amount || 0);
                return `
                <tr>
                  <td>${new Date(rp.repayment_date).toLocaleDateString('en-IN')}</td>
                  <td>${rp.repayment_type || 'PAYROLL'}</td>
                  <td>₹ ${parseFloat(rp.amount).toFixed(2)}</td>
                  <td><span class="badge paid">Paid</span></td>
                </tr>
                `;
              }).join('')}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="2" style="text-align: right; font-weight: bold;">Total Repaid:</td>
                <td colspan="2" style="font-weight: bold;">₹ ${totalPaid.toFixed(2)}</td>
              </tr>
            </tfoot>
          </table>
        `;
      } else {
        repaymentTable = `<p class="no-repayments">No repayments made yet.</p>`;
      }

      const principal = parseFloat(loan.amount || loan.principal_amount || 0).toFixed(2);
      const remaining = parseFloat(loan.remaining_balance || 0).toFixed(2);
      
      loanRows += `
        <div class="loan-card">
          <div class="loan-header">
            <h3>${loan.loan_type_name || 'Personal Loan'}</h3>
            <span class="loan-status ${loan.status.toLowerCase()}">${loan.status}</span>
          </div>
          <div class="loan-details">
            <div class="detail-box">
              <span class="label">Principal Amount</span>
              <span class="value">₹ ${principal}</span>
            </div>
            <div class="detail-box">
              <span class="label">Remaining Balance</span>
              <span class="value">₹ ${remaining}</span>
            </div>
            <div class="detail-box">
              <span class="label">EMI Amount</span>
              <span class="value">₹ ${parseFloat(loan.emi_amount || 0).toFixed(2)}</span>
            </div>
            <div class="detail-box">
              <span class="label">Duration</span>
              <span class="value">${loan.duration_months || 0} Months</span>
            </div>
          </div>
          <div class="loan-repayments">
            <h4>Repayment Schedule</h4>
            ${repaymentTable}
          </div>
        </div>
      `;
    }
  }

  const contentHtml = `
    <style>
      .loan-card { border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px; margin-bottom: 30px; box-shadow: 0 1px 3px rgba(0,0,0,0.05); }
      .loan-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; padding-bottom: 15px; border-bottom: 1px dashed #cbd5e1; }
      .loan-header h3 { margin: 0; color: #0f172a; font-size: 18px; }
      .loan-status { padding: 4px 12px; border-radius: 20px; font-size: 12px; font-weight: 600; text-transform: uppercase; }
      .loan-status.active { background-color: #dcfce7; color: #166534; }
      .loan-status.approved { background-color: #e0f2fe; color: #075985; }
      .loan-status.closed { background-color: #f1f5f9; color: #475569; }
      .loan-status.pending { background-color: #fef9c3; color: #854d0e; }
      .loan-details { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin-bottom: 20px; }
      .detail-box { background-color: #f8fafc; padding: 12px; border-radius: 8px; }
      .detail-box .label { display: block; font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 600; margin-bottom: 4px; }
      .detail-box .value { display: block; font-size: 15px; color: #0f172a; font-weight: 600; }
      .loan-repayments h4 { margin: 0 0 10px 0; color: #334155; font-size: 14px; }
      .repayment-table { width: 100%; border-collapse: collapse; font-size: 13px; }
      .repayment-table th, .repayment-table td { padding: 10px 12px; text-align: left; border-bottom: 1px solid #e2e8f0; }
      .repayment-table th { background-color: #f8fafc; color: #475569; font-weight: 600; }
      .repayment-table tfoot td { background-color: #f8fafc; border-bottom: none; border-top: 2px solid #cbd5e1; }
      .badge.paid { background-color: #dcfce7; color: #166534; padding: 3px 8px; border-radius: 4px; font-size: 11px; font-weight: 500; }
      .no-repayments { color: #64748b; font-size: 13px; font-style: italic; }
      .no-data { text-align: center; color: #64748b; padding: 40px; background: #f8fafc; border-radius: 8px; }
      .footer-box { margin-top: 16px; border-top: 1.5px solid #e2e8f0; padding-top: 10px; font-size: 10px; color: #334155; line-height: 1.6; page-break-inside: avoid; }
    </style>
    
    <div style="text-align:center; font-size: 10px; color: #0369a1; margin-bottom: 16px; font-weight: 500; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0;">
      <strong>Employee Name:</strong> ${employeeName} &nbsp;|&nbsp; 
      <strong>Employee Code:</strong> ${emp.employee_code || 'N/A'} &nbsp;|&nbsp; 
      <strong>Department:</strong> ${emp.department_name || 'N/A'} &nbsp;|&nbsp; <strong>PAN:</strong> ${emp.pan_number || 'N/A'} &nbsp;|&nbsp; 
      <strong>Date:</strong> ${new Date().toLocaleDateString('en-IN')}
    </div>

    ${loanRows}

    `;
  
  const html = pdfHelper.wrapHtml(emp.company_name || 'Company Name', contentHtml, 'ANNUAL LOAN STATEMENT', `For the Year ${startYear}`, emp.company_logo);

  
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
