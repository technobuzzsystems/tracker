const PDFDocument = require('pdfkit');

const fmt = (val) => {
    const num = parseFloat(val);
    if (isNaN(num)) return '0.00';
    return num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
};

const generateForm16PartB = (data) => {
    return new Promise((resolve, reject) => {
        try {
            const doc = new PDFDocument({ margin: 40, size: 'A4', autoPageBreak: true });
            const chunks = [];
            
            doc.on('data', chunk => chunks.push(chunk));
            doc.on('end', () => resolve(Buffer.concat(chunks)));

            const PAGE_W = 595.28;
            const MARGIN = 40;
            const CONTENT_W = PAGE_W - MARGIN * 2;
            let y = MARGIN;

            // Company Branding
            doc.font('Helvetica-Bold').fontSize(16).text(data.company.name || 'Company Name', { align: 'center' });
            
            const rawAddress = data.company.address || '';
            const cleanAddress = rawAddress.replace(/[\r\n]+/g, ' ').trim();
            doc.font('Helvetica').fontSize(10).text(cleanAddress, { align: 'center' });
            
            doc.moveDown(0.5);
            doc.text(`PAN: ${data.company.pan_no || '_________________'}    |    TAN: ${data.company.tan_no || '_________________'}`, { align: 'center' });
            doc.moveDown(2);

            // Header
            doc.font('Helvetica-Bold').fontSize(14).text('FORM NO. 16', { align: 'center' });
            doc.moveDown(0.5);
            doc.fontSize(10).text('[See rule 31(1)(a)]', { align: 'center' });
            doc.moveDown(0.5);
            doc.fontSize(12).text('PART B (Annexure)', { align: 'center' });
            doc.moveDown(1);
            
            doc.font('Helvetica').fontSize(10);
            doc.text(`Details of Salary paid and any other income and tax deducted`, { align: 'center' });
            doc.moveDown(2);

            const TABLE_TOP = doc.y;

            // Draw header background and border
            doc.rect(MARGIN - 5, TABLE_TOP - 5, CONTENT_W + 10, 20).fillAndStroke('#f0f0f0', '#000000');
            doc.fillColor('#000000');

            const drawRow = (col1, col2, col3, col4 = '') => {
                const rowHeight = Math.max(
                    doc.heightOfString(col1, { width: 30 }),
                    doc.heightOfString(col2, { width: 250 }),
                    doc.heightOfString(col3, { width: 100 }),
                    doc.heightOfString(col4, { width: 100 })
                );
                
                if (doc.y + rowHeight > 780) {
                    doc.addPage();
                }
                const startY = doc.y;
                
                doc.text(col1, MARGIN, startY, { width: 30 });
                let maxY = doc.y;
                
                doc.text(col2, MARGIN + 40, startY, { width: 250 });
                if (doc.y > Math.floor(maxY)) maxY = doc.y;
                
                doc.text(col3, MARGIN + 300, startY, { width: 100, align: 'right' });
                if (doc.y > Math.floor(maxY)) maxY = doc.y;
                
                doc.text(col4, MARGIN + 410, startY, { width: 100, align: 'right' });
                if (doc.y > Math.floor(maxY)) maxY = doc.y;
                
                // Draw a faint bottom border for the row
                doc.lineWidth(0.5).strokeColor('#e0e0e0');
                doc.moveTo(MARGIN - 5, maxY + 2).lineTo(MARGIN + CONTENT_W + 5, maxY + 2).stroke();
                doc.strokeColor('#000000'); // reset
                
                doc.text('', MARGIN, maxY);
                doc.moveDown(0.5);
            };

            doc.font('Helvetica-Bold');
            doc.text('S.No.', MARGIN, TABLE_TOP, { width: 30 });
            doc.text('Description', MARGIN + 40, TABLE_TOP, { width: 250 });
            doc.text('Rs.', MARGIN + 300, TABLE_TOP, { width: 100, align: 'right' });
            doc.text('Rs.', MARGIN + 410, TABLE_TOP, { width: 100, align: 'right' });
            
            doc.text('', MARGIN, TABLE_TOP + 12);
            doc.moveDown(0.5);
            doc.font('Helvetica');

            let sNo = 1;

            drawRow(`${sNo++}.`, 'Gross Salary', '', '');
            drawRow('', '(a) Salary as per provisions contained in section 17(1)', fmt(data.totalGross));
            drawRow('', '(b) Value of perquisites under section 17(2) (as per Form No. 12BA, wherever applicable)', '0.00');
            drawRow('', '(c) Profits in lieu of salary under section 17(3) (as per Form No. 12BA, wherever applicable)', '0.00');
            drawRow('', '(d) Total', '', fmt(data.totalGross));
            drawRow('', '(e) Reported total amount of salary received from other employer(s)', '0.00');
            
            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Less: Allowances to the extent exempt under section 10', '', fmt(data.hraExemption || 0));
            
            doc.moveDown(0.5);
            const balance = Math.max(0, data.totalGross - (data.hraExemption || 0));
            drawRow(`${sNo++}.`, 'Balance (1 - 2)', '', fmt(balance));

            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Deductions under section 16', '', '');
            drawRow('', '(a) Standard deduction under section 16(ia)', fmt(data.standardDeduction));
            drawRow('', '(b) Entertainment allowance under section 16(ii)', '0.00');
            drawRow('', '(c) Tax on employment under section 16(iii)', fmt(data.totalPT));
            drawRow('', 'Total of deductions under section 16', '', fmt(data.standardDeduction + data.totalPT));

            doc.moveDown(0.5);
            const incomeChargeable = Math.max(0, balance - data.standardDeduction - data.totalPT);
            drawRow(`${sNo++}.`, 'Income chargeable under the head "Salaries" (3 - 4)', '', fmt(incomeChargeable));

            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Any other income reported by the employee', '', fmt(data.otherIncome || 0));
            
            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Less: Loss from house property (Home Loan Interest)', '', fmt(data.homeLoanInterest || 0));
            
            doc.moveDown(0.5);
            const grossTotalIncome = Math.max(0, incomeChargeable + (data.otherIncome || 0) - (data.homeLoanInterest || 0));
            drawRow(`${sNo++}.`, 'Gross Total Income (5 + 6 - 7)', '', fmt(grossTotalIncome));

            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Deductions under Chapter VI-A', '', '');
            drawRow('', '(A) Section 80C, 80CCC and 80CCD(1)', fmt(data.declared80C));
            drawRow('', '(B) Section 80CCD(1B)', fmt(data.declared80CCD || 0));
            const otherChapterVIA = (data.totalChapterVIA || 0) - (data.declared80C || 0) - (data.declared80CCD || 0);
            drawRow('', '(C) Other sections (80D, 80E, 80G, 80TTA, etc.)', fmt(Math.max(0, otherChapterVIA)));
            drawRow('', 'Total Chapter VI-A Deductions', '', fmt(data.totalChapterVIA));

            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Total Income (7 - 8)', '', fmt(data.totalTaxable));

            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Tax on total income', '', fmt(data.computedTax));

            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Rebate under section 87A', '', fmt(data.rebate87A || 0));

            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Surcharge', '', '0.00');

            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Health and education cess', '', fmt(data.cess || 0));

            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Tax payable (10 + 12 + 13 - 11)', '', fmt(data.netTaxPayable));

            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Less: Relief under section 89', '', '0.00');

            doc.moveDown(0.5);
            drawRow(`${sNo++}.`, 'Net tax payable (14 - 15)', '', fmt(data.netTaxPayable));

            doc.text('', MARGIN, doc.y);
            // doc.addPage(); // Removed so Verification stays on page 2
            doc.font('Helvetica-Bold').text('Verification', MARGIN, doc.y, { align: 'center', width: CONTENT_W });
            doc.moveDown(1);
            
            const authSig = data.company.authorized_signatory || '__________________________';
            const sigDesig = data.company.signatory_designation || '__________________________';
            const verifyText = `I, ${authSig}, son/daughter of __________________________ working in the capacity of ${sigDesig} do hereby certify that the information given above is true, complete and correct and is based on the books of account, documents, TDS statements, and other available records.`;
            doc.font('Helvetica').text(verifyText, MARGIN, doc.y, { align: 'left', width: CONTENT_W });
            
            doc.moveDown(3);
            const sigY = doc.y;
            doc.text(`Place: ${data.company.address ? data.company.address.split(',')[0] : '____________________'}`, MARGIN, sigY);
            
            const today = new Date().toLocaleDateString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric' });
            doc.text(`Date: ${today}`, MARGIN, sigY + 20);
            
            doc.text('(Signature of person responsible for deduction of tax)', MARGIN, sigY, { align: 'right', width: CONTENT_W });
            doc.text(`Full Name: ${authSig}`, MARGIN, sigY + 20, { align: 'right', width: CONTENT_W });

            // Add Footer Branding
            doc.moveDown(4);
            doc.fontSize(8).fillColor('#888888').text('Generated by Enterprise Payroll (www.enterprisepayroll.com)', MARGIN, doc.page.height - 50, { align: 'center', width: CONTENT_W });

            doc.end();
        } catch (err) {
            reject(err);
        }
    });
};

module.exports = { generateForm16PartB };
