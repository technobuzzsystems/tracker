const puppeteer = require('puppeteer');

const fmt = (val) => {
  const num = parseFloat(val);
  if (isNaN(num)) return '₹ 0.00';
  return '₹ ' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const generateTaxSummaryPDF = async (data, res) => {
    const {
        employee, company, financialYear, totalGross, totalTaxable,
        totalTDS, computedTax, cess, rebate87A, earningsBreakdown,
        declarations, monthWiseTDS, quarters, regime,
        totalPF, totalPT, totalESI, totalLWF,
        declared80C, declared80D, hraExemption, standardDeduction,
        totalChapterVIA
    } = data;

    const eb = earningsBreakdown || {};
    const qs = quarters || { Q1:{gross:0,tds:0}, Q2:{gross:0,tds:0}, Q3:{gross:0,tds:0}, Q4:{gross:0,tds:0} };
    const mws = monthWiseTDS || {};
    const sec80c = declarations
        ? (typeof declarations.section_80c === 'string' ? JSON.parse(declarations.section_80c || '{}') : (declarations.section_80c || {}))
        : {};
    const sec80d = declarations
        ? (typeof declarations.section_80d === 'string' ? JSON.parse(declarations.section_80d || '{}') : (declarations.section_80d || {}))
        : {};

    const liability = Math.max(0, (computedTax || 0) + (cess || 0) - (rebate87A || 0));
    const balance = liability - (totalTDS || 0);
    const sd = standardDeduction || 50000;

    const earningsRows = [
        ['Basic Salary', eb.basic || 0],
        ['House Rent Allowance (HRA)', eb.hra || 0],
        ['Special Allowance', eb.special || 0],
        ['Medical Allowance', eb.medical || 0],
        ['Conveyance Allowance', eb.conveyance || 0],
        ['Bonus', eb.bonus || 0],
        ['Overtime', eb.overtime || 0],
    ];

    const buildRows = (rows, totalLabel, totalValue) => {
        return rows.map(([ label, amount ], i) => `
            <tr class="${i % 2 === 0 ? '' : 'alt'}">
                <td>${label}</td>
                <td class="amount">${fmt(amount)}</td>
            </tr>
        `).join('') + `
            <tr class="total-row">
                <td>${totalLabel}</td>
                <td class="amount">${fmt(totalValue)}</td>
            </tr>
        `;
    };

    const pdfHelper = require('../../utils/pdfHelper');
    const logoBase64 = pdfHelper.getBase64Logo(company.logo_url);
    const logoHtml = logoBase64 ? `<img src="${logoBase64}" style="max-height: 50px; display: block; margin: 0 auto 10px auto;" />` : '';

    const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { height: 100%; margin: 0; }
  body { font-family: 'Inter', sans-serif; padding: 36px; color: #1e293b; background: #fff; font-size: 13px; display: flex; flex-direction: column; min-height: 100vh; }

  .header { text-align: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 18px; margin-bottom: 24px; }
  .header h1 { font-size: 22px; color: #0f172a; margin-bottom: 4px; }
  .header h2 { font-size: 14px; color: #1e40af; font-weight: 600; margin-bottom: 4px; }
  .header p  { font-size: 12px; color: #64748b; }

  .emp-box {
    display: grid; grid-template-columns: repeat(3, 1fr);
    gap: 8px; background: #f8fafc; border: 1px solid #e2e8f0;
    border-radius: 8px; padding: 14px 18px; margin-bottom: 22px;
  }
  .emp-box .field { font-size: 12px; }
  .emp-box .field span { color: #64748b; }
  .emp-box .field strong { color: #0f172a; }

  .summary-cards {
    display: grid; grid-template-columns: repeat(4, 1fr);
    gap: 12px; margin-bottom: 24px;
  }
  .card { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
  .card .lbl { font-size: 10px; text-transform: uppercase; color: #64748b; font-weight: 600; margin-bottom: 5px; }
  .card .val { font-size: 16px; font-weight: 700; color: #0f172a; }
  .card.blue  { border-color: #bfdbfe; background: #eff6ff; }
  .card.blue .val { color: #1e40af; }
  .card.green { border-color: #bbf7d0; background: #f0fdf4; }
  .card.green .val { color: #15803d; }
  .card.red   { border-color: #fecaca; background: #fff5f5; }
  .card.red   .val { color: #b91c1c; }

  .section { margin-bottom: 22px; page-break-inside: avoid; }
  .section-title {
    background: #1e40af; color: #fff; font-weight: 700;
    font-size: 11px; text-transform: uppercase;
    padding: 7px 12px; border-radius: 6px 6px 0 0;
    letter-spacing: 0.5px;
  }
  table { width: 100%; border-collapse: collapse; border: 1px solid #e2e8f0; border-top: none; border-radius: 0 0 6px 6px; overflow: hidden; page-break-inside: avoid; }
  td, th { padding: 8px 12px; border-bottom: 1px solid #e2e8f0; }
  tr:last-child td { border-bottom: none; }
  tr.alt td { background: #f8fafc; }
  tr.total-row td { background: #dbeafe; font-weight: 700; color: #1e40af; font-size: 13px; }
  td.amount { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  th { background: #f1f5f9; color: #475569; font-weight: 600; font-size: 11px; text-transform: uppercase; }
  th.amount { text-align: right; white-space: nowrap; }
  
  table.compact-table td, table.compact-table th { padding: 4px 6px; font-size: 9px; text-align: center; white-space: nowrap; }

  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 22px; page-break-inside: avoid; }

  .note {
    background: #fefce8; border: 1px solid #fde68a;
    border-radius: 6px; padding: 12px 16px;
    font-size: 11px; color: #78350f; line-height: 1.6;
    margin-top: 24px;
  }
  .footer-sig {
    display: flex; justify-content: space-between;
    margin-top: 24px; padding-top: 14px;
    border-top: 1px solid #e2e8f0; font-size: 12px;
  }
  .footer-box { margin-top: auto !important; text-align: center !important; margin-top: 16px; border-top: 1.5px solid #e2e8f0; padding-top: 10px; font-size: 10px; color: #334155; line-height: 1.6; page-break-inside: avoid; }
</style>
</head>
<body>

<div class="header">
  ${logoHtml}
  <h1>${company.name || 'Company Name'}</h1>
  <h2>ANNUAL TAX SUMMARY</h2>
  <p>Financial Year: ${financialYear} &nbsp;|&nbsp; Generated On: ${new Date().toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'})}</p>
</div>

<div class="emp-box">
  <div class="field"><span>Employee Name: </span><strong>${employee.fullName || 'N/A'}</strong></div>
  <div class="field"><span>Employee Code: </span><strong>${employee.id || 'N/A'}</strong></div>
  <div class="field"><span>PAN: </span><strong>${employee.pan || 'N/A'}</strong></div>
  <div class="field"><span>Department: </span><strong>${employee.department || 'N/A'}</strong></div>
  <div class="field"><span>Designation: </span><strong>${employee.designation || 'N/A'}</strong></div>
  <div class="field"><span>Tax Regime: </span><strong>${regime === 'old' ? 'Old Regime' : 'New Regime'}</strong></div>
</div>

<div class="summary-cards">
  <div class="card blue">
    <div class="lbl">Gross Salary</div>
    <div class="val">${fmt(totalGross)}</div>
  </div>
  <div class="card">
    <div class="lbl">Taxable Income</div>
    <div class="val">${fmt(totalTaxable)}</div>
  </div>
  <div class="card ${liability > 0 ? 'red' : 'green'}">
    <div class="lbl">Tax Liability</div>
    <div class="val">${fmt(liability)}</div>
  </div>
  <div class="card ${balance < 0 ? 'green' : (balance > 0 ? 'red' : '')}">
    <div class="lbl">${balance < 0 ? 'Refund Due' : 'Balance Payable'}</div>
    <div class="val">${fmt(Math.abs(balance))}</div>
  </div>
</div>

<!-- 1. EARNINGS -->
<div class="section">
  <div class="section-title">1. Earnings Summary</div>
  <table>
    <thead><tr><th>Earnings Head</th><th class="amount">Annual Amount</th></tr></thead>
    <tbody>
      ${buildRows(earningsRows, 'TOTAL GROSS SALARY', totalGross)}
    </tbody>
  </table>
</div>

<!-- 2 & 3 side by side -->
<div class="two-col">
  <!-- 2. DEDUCTIONS -->
  <div class="section" style="margin-bottom:0">
    <div class="section-title">2. Statutory Deductions</div>
    <table>
      <thead><tr><th>Head</th><th class="amount">Amount</th></tr></thead>
      <tbody>
        ${[['Employee PF',totalPF||0],['ESI',totalESI||0],['Professional Tax',totalPT||0],['LWF',totalLWF||0]]
            .map(([l,v],i)=>`<tr class="${i%2===0?'':'alt'}"><td>${l}</td><td class="amount">${fmt(v)}</td></tr>`).join('')}
        <tr class="total-row"><td>TOTAL DEDUCTIONS</td><td class="amount">${fmt((totalPF||0)+(totalESI||0)+(totalPT||0)+(totalLWF||0))}</td></tr>
      </tbody>
    </table>
  </div>

  <!-- 3. COMPUTATION -->
  <div class="section" style="margin-bottom:0">
    <div class="section-title">3. Income Tax Computation</div>
    <table>
      <thead><tr><th>Description</th><th class="amount">Amount</th></tr></thead>
      <tbody>
        <tr><td>Gross Salary</td><td class="amount">${fmt(totalGross)}</td></tr>
        <tr class="alt"><td>Less: HRA Exemption</td><td class="amount">${fmt(hraExemption||0)}</td></tr>
        <tr><td>Less: Standard Deduction</td><td class="amount">${fmt(sd)}</td></tr>
        <tr class="alt"><td>Less: Chapter VI-A</td><td class="amount">${fmt(totalChapterVIA||0)}</td></tr>
        <tr class="total-row"><td>TOTAL TAXABLE INCOME</td><td class="amount">${fmt(totalTaxable)}</td></tr>
      </tbody>
    </table>
  </div>
</div>

<!-- 4. TAX + 5. DECLARATIONS side by side -->
<div class="two-col">
  <!-- TAX CALCULATION -->
  <div class="section" style="margin-bottom:0">
    <div class="section-title">4. Tax Calculation</div>
    <table>
      <thead><tr><th>Description</th><th class="amount">Amount</th></tr></thead>
      <tbody>
        <tr><td>Income Tax (before cess)</td><td class="amount">${fmt(computedTax||0)}</td></tr>
        <tr class="alt"><td>Health &amp; Education Cess (4%)</td><td class="amount">${fmt(cess||0)}</td></tr>
        <tr><td>Rebate u/s 87A</td><td class="amount">${fmt(rebate87A||0)}</td></tr>
        <tr><td>Total TDS Deducted</td><td class="amount">${fmt(totalTDS||0)}</td></tr>
        <tr class="total-row"><td>NET TAX LIABILITY</td><td class="amount">${fmt(liability)}</td></tr>
      </tbody>
    </table>
  </div>

  <!-- TAX DECLARATIONS (only show if old regime) -->
  <div class="section" style="margin-bottom:0">
    <div class="section-title">5. Tax Declarations (Chapter VI-A)</div>
    <table>
      <thead><tr><th>Section</th><th class="amount">Amount</th></tr></thead>
      <tbody>
        <tr><td>Section 80C (PF, PPF, LIC, ELSS…)</td><td class="amount">${fmt(declared80C||0)}</td></tr>
        <tr class="alt"><td>Section 80D (Medical Insurance)</td><td class="amount">${fmt(declared80D||0)}</td></tr>
        <tr><td>Other Deductions (80CCD, 80E, 80G, 80TTA, etc.)</td><td class="amount">${fmt(Math.max(0, (totalChapterVIA||0) - (declared80C||0) - (declared80D||0)))}</td></tr>
        <tr class="total-row"><td>TOTAL CHAPTER VI-A</td><td class="amount">${fmt(totalChapterVIA||0)}</td></tr>
        <tr><td colspan="2" style="font-size:11px;color:#64748b;padding-top:6px">
          ${regime === 'new' ? '⚠️ New Regime: Chapter VI-A deductions are not applicable.' : ''}
        </td></tr>
      </tbody>
    </table>
  </div>
</div>

<!-- 6. QUARTER-WISE TDS -->
<div class="section">
  <div class="section-title">6. Quarter-Wise TDS Summary</div>
  <table>
    <thead><tr><th>Quarter</th><th class="amount">Salary Paid</th><th class="amount">TDS Deducted</th></tr></thead>
    <tbody>
      ${['Q1','Q2','Q3','Q4'].map((q,i) => `
        <tr class="${i%2===0?'':'alt'}">
          <td>${q} ${q==='Q1'?'(Apr–Jun)':q==='Q2'?'(Jul–Sep)':q==='Q3'?'(Oct–Dec)':'(Jan–Mar)'}</td>
          <td class="amount">${fmt(qs[q]?.gross||0)}</td>
          <td class="amount">${fmt(qs[q]?.tds||0)}</td>
        </tr>
      `).join('')}
      <tr class="total-row">
        <td>TOTAL</td>
        <td class="amount">${fmt(totalGross)}</td>
        <td class="amount">${fmt(totalTDS)}</td>
      </tr>
    </tbody>
  </table>
</div>

<!-- 7. MONTH-WISE TDS -->
<div class="section">
  <div class="section-title">7. Month-Wise TDS Summary</div>
  <table class="compact-table">
    <thead><tr>
      ${['April','May','June','July','August','September','October','November','December','January','February','March']
        .map(m=>`<th class="amount" style="font-size:10px">${m.substring(0,3)}</th>`).join('')}
    </tr></thead>
    <tbody><tr>
      ${['April','May','June','July','August','September','October','November','December','January','February','March']
        .map(m=>`<td class="amount">${fmt(mws[m]||0)}</td>`).join('')}
    </tr></tbody>
  </table>
</div>

<!-- 8. NET TAX POSITION -->
<div class="section">
  <div class="section-title">8. Net Tax Position</div>
  <table>
    <thead><tr><th>Description</th><th class="amount">Amount</th></tr></thead>
    <tbody>
      <tr><td>Total Tax Liability</td><td class="amount">${fmt(liability)}</td></tr>
      <tr class="alt"><td>Less: Total TDS Deducted</td><td class="amount">${fmt(totalTDS||0)}</td></tr>
      ${balance > 0
        ? `<tr class="total-row"><td>Balance Tax Payable</td><td class="amount">${fmt(balance)}</td></tr>`
        : `<tr class="total-row"><td>Refund Due to Employee</td><td class="amount">${fmt(Math.abs(balance))}</td></tr>`
      }
    </tbody>
  </table>
</div>

<div class="note">
  <strong>Disclaimer:</strong> This Annual Tax Summary is generated from payroll records of <strong>${company.name}</strong> for employee reference and tax planning purposes only.
  It is <strong>NOT</strong> a substitute for the statutory Form 16 issued under the Income Tax Act, 1961.
</div>

</body>
</html>`;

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

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="tax-summary.pdf"`);
    res.send(pdfBuffer);
};

module.exports = { generateTaxSummaryPDF };
