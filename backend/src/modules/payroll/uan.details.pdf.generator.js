const puppeteer = require('puppeteer');
const db = require('../../config/database');
const settingsService = require('../settings/settings.service');
const pdfHelper = require('../../utils/pdfHelper');

exports.generate = async (employeeId) => {
  const { rows: empRows } = await db.query(
    `SELECT e.first_name, e.last_name, e.employee_code, e.pan_number, 
            e.contact_number, e.date_of_birth, e.gender, e.aadhaar_number,
            e.pf_number as uan, e.pf_number, e.hire_date,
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

  const contentHtml = `
<style>
  .card-container {
    border: 2px solid #15803d; border-radius: 12px; width: 80%; margin: 0 auto;
    background: #f0fdf4; padding: 20px; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1);
  }
  .card-header {
    display: flex; justify-content: space-between; align-items: center;
    border-bottom: 2px solid #bbf7d0; padding-bottom: 15px; margin-bottom: 15px;
  }
  .card-header h3 { color: #166534; margin: 0; font-size: 18px; }
  .epfo-logo { font-weight: 800; color: #166534; font-size: 24px; letter-spacing: 1px; }
  .uan-display {
    text-align: center; margin: 20px 0; padding: 15px;
    background: #fff; border: 1px dashed #22c55e; border-radius: 8px;
  }
  .uan-display .label { font-size: 12px; color: #64748b; text-transform: uppercase; font-weight: 600; margin-bottom: 5px; }
  .uan-display .value { font-size: 28px; font-weight: 700; color: #166534; letter-spacing: 2px; }
  .details-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; }
  .field { font-size: 13px; background: #fff; padding: 8px 12px; border-radius: 6px; border: 1px solid #dcfce7; }
  .field span { color: #64748b; display: block; font-size: 11px; margin-bottom: 3px; }
  .field strong { color: #0f172a; }
  .footer-note { text-align: center; margin-top: 20px; font-size: 11px; color: #166534; font-weight: 500; margin-bottom: 30px; }
  .footer-box { margin-top: 16px; border-top: 1.5px solid #e2e8f0; padding-top: 10px; font-size: 10px; color: #334155; line-height: 1.6; page-break-inside: avoid; }
</style>

<div style="text-align:center; font-size: 10px; color: #0369a1; margin-bottom: 16px; font-weight: 500; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0;">
  <strong>Employee Name:</strong> ${employeeName} &nbsp;|&nbsp; 
  <strong>Employee Code:</strong> ${emp.employee_code || 'N/A'} &nbsp;|&nbsp; 
  <strong>Department:</strong> ${emp.department_name || 'N/A'} &nbsp;|&nbsp; <strong>PAN:</strong> ${emp.pan_number || 'N/A'} &nbsp;|&nbsp; 
  <strong>Date:</strong> ${new Date().toLocaleDateString('en-IN')}
</div>

<div class="card-container">
  <div class="card-header">
    <div class="epfo-logo">EPFO</div>
    <h3>Member Passbook / UAN Card Info</h3>
  </div>
  
  <div class="uan-display">
    <div class="label">Universal Account Number (UAN)</div>
    <div class="value">${emp.uan || 'Not Available'}</div>
  </div>

  <div class="details-grid">
    <div class="field"><span>Member Name</span><strong>${employeeName}</strong></div>
    <div class="field"><span>PF Member ID</span><strong>${emp.pf_number || 'N/A'}</strong></div>
    <div class="field"><span>Aadhaar Number</span><strong>${emp.aadhaar_number || 'N/A'}</strong></div>
    <div class="field"><span>PAN</span><strong>${emp.pan_number || 'N/A'}</strong></div>
    <div class="field"><span>Date of Birth</span><strong>${emp.date_of_birth ? new Date(emp.date_of_birth).toLocaleDateString('en-IN') : 'N/A'}</strong></div>
    <div class="field"><span>Date of Joining</span><strong>${emp.hire_date ? new Date(emp.hire_date).toLocaleDateString('en-IN') : 'N/A'}</strong></div>
  </div>

  <div class="footer-note">
    Please link your Aadhaar with UAN on the EPFO member portal for seamless PF services.
  </div>
</div>

`;

  const html = pdfHelper.wrapHtml(emp.company_name || 'Company Name', contentHtml, 'UNIVERSAL ACCOUNT NUMBER (UAN) DETAILS', emp.company_logo);

  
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
