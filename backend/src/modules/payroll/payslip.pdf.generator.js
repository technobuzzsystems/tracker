/**
 * payslip.pdf.generator.js
 *
 * Generates a professional Enterprise A4 portrait payslip PDF using PDFKit.
 * All values come exclusively from the payslip retrieval service output (DTO).
 */

const PDFDocument = require('pdfkit');

// ─── Colour palette ───────────────────────────────────────────────────────────
const COLOR = {
  headerBg:    '#1a3c5e',   // dark navy
  headerText:  '#ffffff',
  sectionBg:   '#f4f6f9',   // very light grey for table headers
  sectionText: '#1a3c5e',
  border:      '#c0cfe0',
  black:       '#1a1a1a',
  muted:       '#6b7a8d',
  netPayBg:    '#1a3c5e',
  netPayText:  '#ffffff',
};

// ─── Helpers ──────────────────────────────────────────────────────────────────
const MONTH_NAMES = ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const fmt = (val, currency = 'INR') => {
  const symbol = currency === 'INR' ? 'INR ' : currency + ' ';
  const num = parseFloat(val);
  if (isNaN(num)) return symbol + '0.00';
  return symbol + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const fmtNum = (val) => {
  const n = parseFloat(val);
  return isNaN(n) ? '0' : (Number.isInteger(n) ? String(n) : n.toFixed(1));
};

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN  = 40;
const CONTENT_W = PAGE_W - MARGIN * 2;

const fillRect = (doc, x, y, w, h, color) => {
  doc.save().fillColor(color).rect(x, y, w, h).fill().restore();
};

const strokeRect = (doc, x, y, w, h, color = COLOR.border) => {
  doc.save().strokeColor(color).lineWidth(0.5).rect(x, y, w, h).stroke().restore();
};

const hRule = (doc, y, color = COLOR.border) => {
  doc.save().strokeColor(color).lineWidth(0.5).moveTo(MARGIN, y).lineTo(PAGE_W - MARGIN, y).stroke().restore();
};

// ─── Main Generator ───────────────────────────────────────────────────────────

const generatePayslipPDF = (payslipData, res) => {
  const { company, employee, period, attendance, earnings, deductions, netSalary, amountInWords, payslip } = payslipData;
  const currency    = company?.currency || 'INR';
  const monthLabel  = MONTH_NAMES[period?.payMonth] || period?.payMonth;
  const yearLabel   = period?.payYear;

  const doc = new PDFDocument({
    size: 'A4',
    margin: MARGIN,
    bufferPages: true,
    compress: false,
    info: {
      Title: `Payslip – ${employee?.employeeCode} – ${monthLabel} ${yearLabel}`,
      Author: company?.name || 'Company',
      Subject: 'Employee Payslip',
    },
  });

  doc.pipe(res);
  let y = MARGIN;

  // 1. COMPANY HEADER
  if (company?.logo_url) {
    try {
      const fs = require('fs');
      const path = require('path');
      const logoPath = path.join(process.cwd(), company.logo_url);
      if (fs.existsSync(logoPath)) {
        doc.image(logoPath, (PAGE_W - 80) / 2, y, { fit: [80, 50] });
        y += 60;
      }
    } catch (e) { console.error("Error drawing logo in pdfkit", e); }
  }

  doc.save()
     .fillColor(COLOR.headerBg)
     .font('Helvetica-Bold')
     .fontSize(18)
     .text(company?.name || 'Company Name', MARGIN, y, { width: CONTENT_W, align: 'center' })
     .restore();
  
  y += 22;


  const rawAddress = company?.company_address || company?.address || '';
  if (rawAddress) {
    const cleanAddress = rawAddress.replace(/[\r\n]+/g, ', ').replace(/\s+/g, ' ').replace(/,\s*,/g, ',').replace(/^,\s*|\s*,$/g, '').trim();
    const addressHeight = doc.heightOfString(cleanAddress, { width: CONTENT_W, font: 'Helvetica', size: 9 });
    doc.save().fillColor(COLOR.black).font('Helvetica').fontSize(9).text(cleanAddress, MARGIN, y, { width: CONTENT_W, align: 'center' }).restore();
    y += addressHeight + 2;
  }
  
  const contactParts = [];
  if (company?.company_email || company?.email) contactParts.push(`Email: ${company.company_email || company.email}`);
  if (company?.company_phone || company?.phone) contactParts.push(`Phone: ${company.company_phone || company.phone}`);
  if (company?.company_pan || company?.pan_no) contactParts.push(`PAN: ${company.company_pan || company.pan_no}`);
  
  if (contactParts.length > 0) {
    doc.save()
       .fillColor(COLOR.black)
       .font('Helvetica')
       .fontSize(9)
       .text(contactParts.join('  |  '), MARGIN, y, { width: CONTENT_W, align: 'center' })
       .restore();
    y += 12;
  }

  hRule(doc, y, COLOR.border);
  y += 10;

  doc.save()
     .fillColor(COLOR.headerBg)
     .font('Helvetica-Bold')
     .fontSize(12)
     .text(`PAYSLIP FOR THE MONTH OF ${String(monthLabel).toUpperCase()} ${yearLabel}`, MARGIN, y, { width: CONTENT_W, align: 'center' })
     .restore();

  y += 20;

  // 2. EMPLOYEE INFORMATION (Grid)
  const drawRow = (leftKey, leftVal, rightKey, rightVal, rowY) => {
    doc.save().fillColor(COLOR.muted).font('Helvetica').fontSize(9).text(leftKey, MARGIN + 4, rowY);
    doc.save().fillColor(COLOR.black).font('Helvetica').fontSize(9).text(leftVal, MARGIN + 100, rowY, { width: 140 });
    
    doc.save().fillColor(COLOR.muted).font('Helvetica').fontSize(9).text(rightKey, MARGIN + CONTENT_W / 2 + 4, rowY);
    doc.save().fillColor(COLOR.black).font('Helvetica').fontSize(9).text(rightVal, MARGIN + CONTENT_W / 2 + 100, rowY, { width: 140 });
  };

  strokeRect(doc, MARGIN, y, CONTENT_W, 60);
  drawRow('Employee Name:', employee?.fullName || '—', 'Designation:', employee?.designation || '—', y + 8);
  drawRow('Employee Code:', employee?.employeeCode || '—', 'Salary Type:', employee?.salaryType || '—', y + 26);
  drawRow('Department:', employee?.department || '—', 'Payslip Status:', payslip?.status || '—', y + 44);
  y += 70;

  // 3. ATTENDANCE SUMMARY (Bar)
  fillRect(doc, MARGIN, y, CONTENT_W, 20, COLOR.sectionBg);
  strokeRect(doc, MARGIN, y, CONTENT_W, 20);
  
  const attKeys = ['Working Days', 'Present', 'Paid Leave', 'Unpaid Leave', 'Half Day', 'Payable', 'OT Hrs'];
  const attVals = [
    fmtNum(attendance?.workingDays),
    fmtNum(attendance?.presentDays),
    fmtNum(attendance?.paidLeaveDays),
    fmtNum(attendance?.unpaidLeaveDays),
    fmtNum(attendance?.halfDays),
    fmtNum(attendance?.payableDays),
    fmtNum(attendance?.overtimeHours)
  ];
  const attColW = CONTENT_W / 7;
  
  attKeys.forEach((key, i) => {
    doc.save().fillColor(COLOR.muted).font('Helvetica').fontSize(8).text(key + ':', MARGIN + (i * attColW) + 4, y + 6);
    doc.save().fillColor(COLOR.black).font('Helvetica-Bold').fontSize(8).text(attVals[i], MARGIN + (i * attColW) + 55, y + 6);
  });
  y += 30;

  // 4. EARNINGS & DEDUCTIONS SPLIT TABLE
  const midX = MARGIN + CONTENT_W / 2;
  
  // Table Header
  fillRect(doc, MARGIN, y, CONTENT_W, 24, COLOR.sectionBg);
  strokeRect(doc, MARGIN, y, CONTENT_W, 24);
  doc.save().strokeColor(COLOR.border).lineWidth(0.5).moveTo(midX, y).lineTo(midX, y + 24).stroke().restore();
  
  doc.save().fillColor(COLOR.sectionText).font('Helvetica-Bold').fontSize(10).text('EARNINGS', MARGIN + 8, y + 7, { width: CONTENT_W/2 - 16 });
  doc.save().fillColor(COLOR.sectionText).font('Helvetica-Bold').fontSize(10).text('AMOUNT', MARGIN, y + 7, { width: CONTENT_W/2 - 8, align: 'right' });
  doc.save().fillColor(COLOR.sectionText).font('Helvetica-Bold').fontSize(10).text('DEDUCTIONS', midX + 8, y + 7, { width: CONTENT_W/2 - 16 });
  doc.save().fillColor(COLOR.sectionText).font('Helvetica-Bold').fontSize(10).text('AMOUNT', midX, y + 7, { width: CONTENT_W/2 - 8, align: 'right' });
  
  y += 24;
  const tableStartY = y;

  const baseEarnArr = [
    { label: 'Basic Salary', val: earnings?.earnedBasic },
    { label: 'House Rent Allowance', val: earnings?.earnedHra },
    { label: 'Medical Allowance', val: earnings?.earnedMedical },
    { label: 'Travel Allowance', val: earnings?.earnedTravel },
    { label: 'Other Allowances', val: earnings?.earnedAllowances },
    { 
      label: attendance?.overtimeHours ? `Overtime Pay (${attendance.overtimeHours} hrs × ${currency === 'INR' ? 'Rs.' : currency} ${Number(earnings?.overtimeRate || 0).toFixed(2)}/hr)` : 'Overtime Pay', 
      val: earnings?.overtimePay 
    }
  ];

  if (earnings?.dynamicEarningsResolved) {
    earnings.dynamicEarningsResolved.forEach(e => {
      baseEarnArr.push({ label: e.name, val: e.amount });
    });
  }

  // Hide components that evaluate to undefined (masked by settings)
  const earnArr = baseEarnArr.filter(e => e.val !== undefined);

  const baseDedArr = [
    { label: 'Provident Fund', val: deductions?.pf },
    { label: 'ESI', val: deductions?.esi },
    { label: 'Professional Tax', val: deductions?.professionalTax },
    { label: 'Tax Deducted at Source (TDS)', val: deductions?.tds },
    { label: 'Unpaid Leaves Deduction', val: deductions?.lopDeduction }
  ];

  if (deductions?.dynamicDeductionsResolved) {
    deductions.dynamicDeductionsResolved.forEach(d => {
      baseDedArr.push({ label: d.name, val: d.amount });
    });
  }

  const dedArr = baseDedArr.filter(d => d.val !== undefined);

  const maxRows = Math.max(earnArr.length, dedArr.length);
  const rowHeight = 20;

  for (let i = 0; i < maxRows; i++) {
    const e = earnArr[i];
    const d = dedArr[i];
    
    // Left side (Earnings)
    if (e) {
      doc.save().fillColor(COLOR.black).font('Helvetica').fontSize(9).text(e.label, MARGIN + 8, y + 6);
      doc.save().fillColor(COLOR.black).font('Helvetica').fontSize(9).text(fmt(e.val, currency), MARGIN, y + 6, { width: CONTENT_W/2 - 8, align: 'right' });
    }
    // Right side (Deductions)
    if (d) {
      doc.save().fillColor(COLOR.black).font('Helvetica').fontSize(9).text(d.label, midX + 8, y + 6);
      doc.save().fillColor(COLOR.black).font('Helvetica').fontSize(9).text(fmt(d.val, currency), midX, y + 6, { width: CONTENT_W/2 - 8, align: 'right' });
    }
    
    y += rowHeight;
  }

  // Draw table body borders
  strokeRect(doc, MARGIN, tableStartY, CONTENT_W, y - tableStartY);
  doc.save().strokeColor(COLOR.border).lineWidth(0.5).moveTo(midX, tableStartY).lineTo(midX, y).stroke().restore();

  // 5. TOTALS ROW
  fillRect(doc, MARGIN, y, CONTENT_W, 48, COLOR.sectionBg);
  strokeRect(doc, MARGIN, y, CONTENT_W, 48);
  doc.save().strokeColor(COLOR.border).lineWidth(0.5).moveTo(midX, y).lineTo(midX, y + 48).stroke().restore();

  // Earnings Summary (3 lines)
  doc.save().fillColor(COLOR.black).font('Helvetica').fontSize(9).text('Salary Earnings', MARGIN + 8, y + 6);
  doc.save().fillColor(COLOR.black).font('Helvetica').fontSize(9).text(fmt(earnings?.fixedGross, currency), MARGIN, y + 6, { width: CONTENT_W/2 - 8, align: 'right' });
  
  doc.save().fillColor(COLOR.black).font('Helvetica').fontSize(9).text('Overtime', MARGIN + 8, y + 20);
  doc.save().fillColor(COLOR.black).font('Helvetica').fontSize(9).text(fmt(earnings?.overtimePay, currency), MARGIN, y + 20, { width: CONTENT_W/2 - 8, align: 'right' });

  doc.save().fillColor(COLOR.black).font('Helvetica-Bold').fontSize(9).text('Gross Earnings', MARGIN + 8, y + 34);
  doc.save().fillColor(COLOR.black).font('Helvetica-Bold').fontSize(9).text(fmt(earnings?.grossSalary, currency), MARGIN, y + 34, { width: CONTENT_W/2 - 8, align: 'right' });

  // Deductions Summary
  doc.save().fillColor(COLOR.black).font('Helvetica-Bold').fontSize(9).text('Total Deductions', midX + 8, y + 34);
  doc.save().fillColor(COLOR.black).font('Helvetica-Bold').fontSize(9).text(fmt(deductions?.totalDeductions, currency), midX, y + 34, { width: CONTENT_W/2 - 8, align: 'right' });

  y += 60;

  // 6. NET PAY HIGHLIGHT
  fillRect(doc, MARGIN, y, CONTENT_W, 30, COLOR.netPayBg);
  doc.save().fillColor(COLOR.netPayText).font('Helvetica-Bold').fontSize(12).text('NET PAY:', MARGIN + 12, y + 10);
  doc.save().fillColor(COLOR.netPayText).font('Helvetica-Bold').fontSize(14).text(fmt(netSalary, currency), MARGIN, y + 9, { width: CONTENT_W - 12, align: 'right' });

  y += 36;

  // 7. FOOTER WITH NET PAY IN WORDS, PAYMENT MODE, TIMESTAMP
  y = PAGE_H - MARGIN - 60;
  
  doc.save()
     .fillColor(COLOR.black)
     .font('Helvetica-Bold')
     .fontSize(9)
     .text(`Net Pay in Words: ${amountInWords || 'Zero'}`, MARGIN, y, { width: CONTENT_W, align: 'left' })
     .restore();
     
  y += 16;
  hRule(doc, y, COLOR.border);
  y += 8;
  
  const generatedDate = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });
  const paymentMode = 'Bank Transfer';
  
  doc.save()
     .fillColor(COLOR.black)
     .font('Helvetica-Bold')
     .fontSize(8)
     .text(`Payment Mode: ${paymentMode}`, MARGIN, y, { width: CONTENT_W/2, align: 'left' })
     .text(`Generated On: ${generatedDate}`, MARGIN + CONTENT_W/2, y, { width: CONTENT_W/2, align: 'right' })
     .restore();
  
  y += 14;

  doc.save().fillColor(COLOR.muted).font('Helvetica').fontSize(8).text('This is a computer-generated payslip and does not require a physical signature.', MARGIN, y, { width: CONTENT_W, align: 'center' });
  y += 14;

  doc.end();
};

module.exports = { generatePayslipPDF };
