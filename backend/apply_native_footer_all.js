const fs = require('fs');
const path = require('path');

const dir = 'd:/Payroll-back/Payroll_backend/src/modules/payroll';
const files = fs.readdirSync(dir).filter(f => f.endsWith('.generator.js') && f !== 'tds.summary.pdf.generator.js' && f !== 'payslip.pdf.generator.js');
// tax.summary.pdf.generator.js is in tax/

const newFooterHtml = `
  const footerHtml = \`
    <div style="width: 100%; font-family: system-ui, -apple-system, sans-serif; font-size: 8px; color: #475569; margin: 0 20px; padding-top: 10px; border-top: 1.5px solid #cbd5e1; display: flex; justify-content: space-between;">
      <div style="width: 70%; text-align: left; line-height: 1.5;">
        <div style="font-weight: 700; color: #0f172a; font-size: 9px; margin-bottom: 2px;">\${company.name || company.company_name || (typeof emp !== 'undefined' ? emp.company_name : '') || 'Company Name'}</div>
        <div>\${(company.address || company.company_address || (typeof emp !== 'undefined' ? emp.company_address : '') || '').replace(/[\\r\\nÐ]+/g, ', ')}</div>
        <div style="margin-top: 2px;">
          PAN: <strong style="color:#0f172a;">\${company.pan_no || company.company_pan || (typeof emp !== 'undefined' ? emp.company_pan : '') || 'N/A'}</strong> &nbsp;|&nbsp; 
          TAN: <strong style="color:#0f172a;">\${company.tan_no || company.company_tan || (typeof emp !== 'undefined' ? emp.company_tan : '') || 'N/A'}</strong> &nbsp;|&nbsp; 
          Email: \${company.email || company.company_email || 'N/A'} &nbsp;|&nbsp; 
          Phone: \${company.phone || company.company_phone || 'N/A'}
        </div>
      </div>
      <div style="width: 30%; text-align: right; line-height: 1.5;">
        <div style="color: #94a3b8; font-size: 7px; margin-bottom: 4px;">This is a computer-generated document and does not require a physical signature.</div>
        <div style="font-weight: 600;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>
      </div>
    </div>
  \`;
`;

for (const file of files) {
  const filePath = path.join(dir, file);
  let content = fs.readFileSync(filePath, 'utf8');

  // Remove the old inline footer-box completely
  content = content.replace(/<div class="footer-box">[\s\S]*?<\/div>\s*`;/g, '`;');

  // Inject footerHtml before puppeteer
  // we look for `const browser = await puppeteer.launch`
  if (!content.includes('const footerHtml =')) {
    content = content.replace(/const browser = await puppeteer\.launch/g, newFooterHtml + '\n  const browser = await puppeteer.launch');
  }

  // Update page.pdf options to use footerTemplate and margins
  content = content.replace(/margin:\s*\{\s*top:\s*'[^']+',\s*bottom:\s*'[^']+',\s*left:\s*'[^']+',\s*right:\s*'[^']+'\s*\}/g, "margin: { top: '20mm', bottom: '25mm', left: '20mm', right: '20mm' }, displayHeaderFooter: true, footerTemplate: footerHtml, headerTemplate: '<div></div>'");
  
  // just in case they don't have explicit margins in page.pdf yet, handle that
  if (!content.includes('displayHeaderFooter: true')) {
     content = content.replace(/const pdfBuffer = await page\.pdf\(\{(.*?)\}\);/s, (match, p1) => {
         return `const pdfBuffer = await page.pdf({ ${p1}, displayHeaderFooter: true, footerTemplate: footerHtml, headerTemplate: '<div></div>', margin: { top: '20mm', bottom: '25mm', left: '20mm', right: '20mm' } });`;
     });
  }

  fs.writeFileSync(filePath, content, 'utf8');
  console.log('Updated ' + file);
}

// Also let's update tds.summary and tax.summary to ensure they have the absolute latest fallback string!
const otherFiles = [
  'd:/Payroll-back/Payroll_backend/src/modules/tax/tax.summary.pdf.generator.js',
  'd:/Payroll-back/Payroll_backend/src/modules/payroll/tds.summary.pdf.generator.js'
];
for(const fp of otherFiles) {
    if(fs.existsSync(fp)) {
       let c = fs.readFileSync(fp, 'utf8');
       const regex = /const footerHtml = `[\s\S]*?`;/g;
       c = c.replace(regex, newFooterHtml.trim());
       fs.writeFileSync(fp, c, 'utf8');
       console.log('Updated ' + path.basename(fp));
    }
}
