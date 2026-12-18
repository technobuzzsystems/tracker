// tax.controller.js
const db = require('../../config/database');
const { isSuperAdmin, isManagement, normalizeRole } = require('../../utils/roleUtils');
const pool = db.pool || db;

const assertEmployeeAccess = async (req, employeeIdOrUserId) => {
  const empRes = await pool.query(
    `SELECT id, company_id, user_id FROM employees WHERE (user_id = $1 OR id = $1) AND deleted_at IS NULL`,
    [employeeIdOrUserId]
  );
  if (empRes.rows.length === 0) {
    const err = new Error('Employee not found');
    err.statusCode = 404;
    throw err;
  }
  const emp = empRes.rows[0];
  const role = normalizeRole(req.user?.role);
  if (!isSuperAdmin(role) && !isManagement(role)) {
    if (req.user.employee_id && emp.id !== req.user.employee_id && emp.user_id !== req.user.id) {
      const err = new Error('Forbidden');
      err.statusCode = 403;
      throw err;
    }
  } else if (!isSuperAdmin(role) && req.user.company_id && emp.company_id !== req.user.company_id) {
    const err = new Error('Forbidden: employee outside your company');
    err.statusCode = 403;
    throw err;
  }
  return emp;
};

const getTaxProfileAndDeclarations = async (req, res, next) => {
    try {
        const { employeeId, financialYear } = req.query;
        if (!employeeId || !financialYear) {
            return res.status(400).json({ success: false, message: 'employeeId and financialYear are required' });
        }

        const emp = await assertEmployeeAccess(req, employeeId);
        const realEmployeeId = emp.id;

        const profileQuery = await pool.query(
            `SELECT * FROM employee_tax_profiles WHERE employee_id = $1 AND financial_year = $2`,
            [realEmployeeId, financialYear]
        );

        const declarationsQuery = await pool.query(
            `SELECT * FROM tax_declarations WHERE employee_id = $1 AND financial_year = $2`,
            [realEmployeeId, financialYear]
        );

        res.status(200).json({
            success: true,
            data: {
                profile: profileQuery.rows[0] || null,
                declarations: declarationsQuery.rows[0] || null
            }
        });
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        next(error);
    }
};

const getAllTaxDeclarations = async (req, res, next) => {
    try {
        const { financialYear } = req.query;
        if (!financialYear) {
            return res.status(400).json({ success: false, message: 'financialYear is required' });
        }

        const role = normalizeRole(req.user.role);
        if (!isManagement(role) && !isSuperAdmin(role)) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        const values = [financialYear];
        let companyClause = '';
        if (!isSuperAdmin(role) && req.user.company_id) {
            values.push(req.user.company_id);
            companyClause = ` AND e.company_id = $${values.length}`;
        }

        const query = await pool.query(`
            SELECT t.*, e.first_name, e.last_name, e.employee_code, p.regime
            FROM tax_declarations t
            JOIN employees e ON t.employee_id = e.id
            LEFT JOIN employee_tax_profiles p ON t.employee_id = p.employee_id AND t.financial_year = p.financial_year
            WHERE t.financial_year = $1${companyClause}
            ORDER BY e.first_name ASC
        `, values);

        res.status(200).json({
            success: true,
            data: query.rows
        });
    } catch (error) {
        next(error);
    }
};

const saveTaxDeclarations = async (req, res, next) => {
    try {
        const { employeeId, financialYear, regime, section80c, section80d, hraDetails, ltaDetails, otherDeductions, section80ccd, homeLoan, otherIncome, previousEmployment, status } = req.body;

        if (!employeeId || !financialYear || !regime) {
             return res.status(400).json({ success: false, message: 'Missing required fields' });
        }

        const emp = await assertEmployeeAccess(req, employeeId);
        const realEmployeeId = emp.id;

        const client = await pool.connect();
        try {
            await client.query('BEGIN');

            // Upsert tax profile (regime)
            await client.query(`
                INSERT INTO employee_tax_profiles (employee_id, financial_year, regime)
                VALUES ($1, $2, $3)
                ON CONFLICT (employee_id, financial_year) 
                DO UPDATE SET regime = EXCLUDED.regime, updated_at = CURRENT_TIMESTAMP
            `, [realEmployeeId, financialYear, regime]);

            // Upsert declarations
            await client.query(`
                INSERT INTO tax_declarations (employee_id, financial_year, section_80c, section_80d, hra_details, lta_details, other_deductions, section_80ccd, home_loan, other_income, previous_employment, status)
                VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
                ON CONFLICT (employee_id, financial_year)
                DO UPDATE SET 
                    section_80c = EXCLUDED.section_80c,
                    section_80d = EXCLUDED.section_80d,
                    hra_details = EXCLUDED.hra_details,
                    lta_details = EXCLUDED.lta_details,
                    other_deductions = EXCLUDED.other_deductions,
                    section_80ccd = EXCLUDED.section_80ccd,
                    home_loan = EXCLUDED.home_loan,
                    other_income = EXCLUDED.other_income,
                    previous_employment = EXCLUDED.previous_employment,
                    status = EXCLUDED.status,
                    updated_at = CURRENT_TIMESTAMP
            `, [
                realEmployeeId, financialYear, 
                JSON.stringify(section80c || {}), 
                JSON.stringify(section80d || {}), 
                JSON.stringify(hraDetails || {}), 
                JSON.stringify(ltaDetails || {}), 
                JSON.stringify(otherDeductions || {}), 
                JSON.stringify(section80ccd || {}),
                JSON.stringify(homeLoan || {}),
                JSON.stringify(otherIncome || {}),
                JSON.stringify(previousEmployment || {}),
                status || 'draft'
            ]);

            await client.query('COMMIT');
            res.status(200).json({ success: true, message: 'Tax declarations saved successfully.' });
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    } catch (error) {
        if (error.statusCode) {
            return res.status(error.statusCode).json({ success: false, message: error.message });
        }
        res.status(500).json({ success: false, message: error.message || 'Failed to save tax declarations' });
    }
};

const updateTaxDeclarationStatus = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!status || !['approved', 'rejected', 'draft', 'submitted'].includes(status)) {
            return res.status(400).json({ success: false, message: 'Invalid status' });
        }

        const role = normalizeRole(req.user.role);
        if (!isManagement(role) && !isSuperAdmin(role)) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        const values = [status, id];
        let companyJoin = '';
        let companyClause = '';
        if (!isSuperAdmin(role) && req.user.company_id) {
            companyJoin = ' FROM tax_declarations td JOIN employees e ON td.employee_id = e.id';
            values.push(req.user.company_id);
            companyClause = ` AND e.company_id = $${values.length}`;
            const result = await pool.query(
                `UPDATE tax_declarations SET status = $1, updated_at = CURRENT_TIMESTAMP
                 WHERE id = $2 AND id IN (
                   SELECT td.id FROM tax_declarations td
                   JOIN employees e ON td.employee_id = e.id
                   WHERE td.id = $2 AND e.company_id = $3
                 )
                 RETURNING *`,
                [status, id, req.user.company_id]
            );
            if (result.rows.length === 0) {
                return res.status(404).json({ success: false, message: 'Declaration not found' });
            }
            return res.status(200).json({ success: true, message: 'Status updated successfully', data: result.rows[0] });
        }

        const result = await pool.query(
            'UPDATE tax_declarations SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2 RETURNING *',
            [status, id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Declaration not found' });
        }

        res.status(200).json({ success: true, message: 'Status updated successfully', data: result.rows[0] });
    } catch (error) {
        next(error);
    }
};

const updateDeclarationSections = async (req, res, next) => {
    try {
        const { id } = req.params;
        const { section80c, section80d, hraDetails, ltaDetails, otherDeductions, section80ccd, homeLoan, otherIncome, previousEmployment } = req.body;

        const role = normalizeRole(req.user.role);
        if (!isManagement(role) && !isSuperAdmin(role)) {
            return res.status(403).json({ success: false, message: 'Forbidden' });
        }

        const values = [
            JSON.stringify(section80c || {}),
            JSON.stringify(section80d || {}),
            JSON.stringify(hraDetails || {}),
            JSON.stringify(ltaDetails || {}),
            JSON.stringify(otherDeductions || {}),
            JSON.stringify(section80ccd || {}),
            JSON.stringify(homeLoan || {}),
            JSON.stringify(otherIncome || {}),
            JSON.stringify(previousEmployment || {}),
            id
        ];

        let companyClause = '';
        if (!isSuperAdmin(role) && req.user.company_id) {
            values.push(req.user.company_id);
            companyClause = ` AND id IN (SELECT td.id FROM tax_declarations td JOIN employees e ON td.employee_id = e.id WHERE td.id = $10 AND e.company_id = $11)`;
        }

        const result = await pool.query(
            `UPDATE tax_declarations SET 
                section_80c = $1,
                section_80d = $2,
                hra_details = $3,
                lta_details = $4,
                other_deductions = $5,
                section_80ccd = $6,
                home_loan = $7,
                other_income = $8,
                previous_employment = $9,
                updated_at = CURRENT_TIMESTAMP
             WHERE id = $10 ${companyClause} RETURNING *`,
            values
        );

        if (result.rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Declaration not found or unauthorized' });
        }

        res.status(200).json({ success: true, message: 'Sections updated successfully', data: result.rows[0] });
    } catch (error) {
        next(error);
    }
};


const { generateForm16PartB } = require('./form16.partB.pdf.generator');
const { generateTaxSummaryPDF } = require('./tax.summary.pdf.generator');
const { calculateAnnualTax } = require('./tax.calculator');

const getForm16Data = async (employeeId, financialYear) => {
    const empQuery = await pool.query(`
        SELECT e.id, e.company_id, e.first_name, e.last_name, e.pan_number, e.employee_code, e.joining_date, d.title as designation, dept.name as department
        FROM employees e
        LEFT JOIN designations d ON e.designation_id = d.id
        LEFT JOIN departments dept ON e.department_id = dept.id
        WHERE e.user_id = $1 OR e.id = $1
    `, [employeeId]);

    if (empQuery.rows.length === 0) throw new Error('Employee not found');
    const realEmployee = empQuery.rows[0];

    const profileQuery = await pool.query(
        `SELECT regime FROM employee_tax_profiles WHERE employee_id = $1 AND financial_year = $2`,
        [realEmployee.id, financialYear]
    );
    const regime = profileQuery.rows[0]?.regime || 'new';

    const declQuery = await pool.query(
        `SELECT * FROM tax_declarations WHERE employee_id = $1 AND financial_year = $2`,
        [realEmployee.id, financialYear]
    );
    
    let total80C = 0;
    let total80D = 0;
    let total80CCD = 0;
    let totalHomeLoanInterest = 0;
    let totalOtherIncome = 0;

    let total80E = 0;
    let total80G = 0;
    let total80TTA = 0;
    let total80TTB = 0;
    let total80U = 0;
    let total80DD = 0;
    let total80DDB = 0;
    let ltaAmountClaimed = 0;
    
    let rentPaid = 0;
    let isMetro = false;
    
    let previousGross = 0;
    let previousTds = 0;
    
    if (declQuery.rows.length > 0) {
        const row = declQuery.rows[0];
        if (row.section_80c) {
            const sec80c = typeof row.section_80c === 'string' ? JSON.parse(row.section_80c) : row.section_80c;
            total80C = Object.keys(sec80c).filter(k => !k.includes('proof') && !k.includes('verification') && !k.includes('status')).reduce((sum, key) => sum + (Number(sec80c[key]) || 0), 0);
        }
        if (row.section_80d) {
            const sec80d = typeof row.section_80d === 'string' ? JSON.parse(row.section_80d) : row.section_80d;
            
            // Limit rules
            const selfFam = Math.min(25000, Number(sec80d.selfAndFamily) || 0);
            const pUnder = Math.min(25000, Number(sec80d.parentsUnder60) || 0);
            const pOver = Math.min(50000, Number(sec80d.parentsOver60) || 0);
            // Parents max is 50k
            const pTotal = Math.min(50000, pUnder + pOver);
            const prev = Math.min(5000, Number(sec80d.preventiveCheckup) || 0);
            
            total80D = selfFam + pTotal + prev;
        }
        if (row.section_80ccd) {
            const sec80ccd = typeof row.section_80ccd === 'string' ? JSON.parse(row.section_80ccd) : row.section_80ccd;
            const emp = Number(sec80ccd.npsEmployee) || 0;
            const add = Math.min(50000, Number(sec80ccd.npsAdditional) || 0);
            total80CCD = emp + add;
        }
        if (row.home_loan) {
            const hl = typeof row.home_loan === 'string' ? JSON.parse(row.home_loan) : row.home_loan;
            totalHomeLoanInterest = Number(hl.interest) || 0;
            // Cap self-occupied home loan interest at 2,00,000
            if (hl.type === 'self' && totalHomeLoanInterest > 200000) {
                totalHomeLoanInterest = 200000;
            }
        }
        if (row.hra_details) {
            const hra = typeof row.hra_details === 'string' ? JSON.parse(row.hra_details) : row.hra_details;
            rentPaid = Number(hra.rentPaid) || 0;
            isMetro = !!hra.isMetro;
        }
        if (row.other_deductions) {
            const od = typeof row.other_deductions === 'string' ? JSON.parse(row.other_deductions) : row.other_deductions;
            total80E = Number(od.section80E) || 0;
            
            if (od.section80G) {
                const amount = Number(od.section80G.amount) || 0;
                const type = od.section80G.type || '100_no_limit';
                if (type.includes('50')) {
                    total80G = amount * 0.5;
                } else {
                    total80G = amount;
                }
            }
            
            total80TTA = Number(od.section80TTA) || 0;
            total80TTB = Number(od.section80TTB) || 0;
            total80U = Number(od.section80U) || 0;
            total80DD = Number(od.section80DD) || 0;
            total80DDB = Number(od.section80DDB) || 0;
        }
        if (row.lta_details) {
            const lta = typeof row.lta_details === 'string' ? JSON.parse(row.lta_details) : row.lta_details;
            ltaAmountClaimed = Number(lta.amountClaimed) || 0;
        }
        if (row.other_income) {
            const oi = typeof row.other_income === 'string' ? JSON.parse(row.other_income) : row.other_income;
            totalOtherIncome = Object.keys(oi).filter(k => !k.includes('proof') && !k.includes('verification') && !k.includes('status')).reduce((sum, key) => sum + (Number(oi[key]) || 0), 0);
        }
        if (row.previous_employment) {
            const pe = typeof row.previous_employment === 'string' ? JSON.parse(row.previous_employment) : row.previous_employment;
            previousGross = Number(pe.grossSalary) || 0;
            previousTds = Number(pe.tds) || 0;
        }
    }
    
    // Employee PF and VPF are part of 80C, handled by tax.calculator.js logic.
    // We pass `total80C` which includes what employee entered, PLUS we should add payroll PF!
    // We will do this after parsing payslips.


    const companyQuery = await pool.query(`SELECT * FROM companies WHERE id = $1`, [realEmployee.company_id]);
    const company = companyQuery.rows[0] || { name: 'TechnoBuzz Systems Pvt Ltd', address: 'Audumbar Pride, Narhe, Pune, Maharashtra 411041, India', pan_no: 'ABCDE1234F' };

    const companySettingsQuery = await pool.query(`SELECT setting_key, setting_value FROM company_settings WHERE deleted_at IS NULL`);
    const settingsMap = {};
    companySettingsQuery.rows.forEach(r => {
        try { settingsMap[r.setting_key] = JSON.parse(r.setting_value); }
        catch (e) { settingsMap[r.setting_key] = r.setting_value; }
    });
    
    if (settingsMap.company_name) company.name = settingsMap.company_name;
    if (settingsMap.company_address) company.address = settingsMap.company_address;
    if (settingsMap.company_pan) company.pan_no = settingsMap.company_pan;
    if (settingsMap.company_tan) company.tan_no = settingsMap.company_tan;
    if (settingsMap.company_email) company.email = settingsMap.company_email;
    if (settingsMap.company_phone) company.phone = settingsMap.company_phone;

    const startYear = parseInt(financialYear.split('-')[0], 10);
    const assessmentYear = `${startYear + 1}-${startYear + 2}`;

    const fyStart = new Date(`${startYear}-04-01`);
    const joiningDate = realEmployee.joining_date ? new Date(realEmployee.joining_date) : fyStart;
    const periodStart = joiningDate > fyStart ? joiningDate : fyStart;

    const payslipQuery = await pool.query(`
        SELECT p.gross_salary, p.total_deductions, p.deductions_snapshot, p.earnings_snapshot, pr.pay_month
        FROM payslips p
        JOIN payroll_runs pr ON p.payroll_run_id = pr.id
        WHERE p.employee_id = $1 
        AND p.deleted_at IS NULL
        AND pr.deleted_at IS NULL
        AND ((pr.pay_year = $2 AND pr.pay_month >= 4) OR (pr.pay_year = $3 AND pr.pay_month <= 3))
    `, [realEmployee.id, startYear, startYear + 1]);
    
    let totalGross = 0;
    let totalPF = 0;
    let totalTDS = 0;
    let totalPT = 0;
    
    const quarters = {
        Q1: { gross: 0, tds: 0 },
        Q2: { gross: 0, tds: 0 },
        Q3: { gross: 0, tds: 0 },
        Q4: { gross: 0, tds: 0 }
    };
    
    const monthNames = ['April','May','June','July','August','September','October','November','December','January','February','March'];
    const monthWiseTDS = {};
    monthNames.forEach(m => monthWiseTDS[m] = 0);
    const monthMap = { 4:'April',5:'May',6:'June',7:'July',8:'August',9:'September',10:'October',11:'November',12:'December',1:'January',2:'February',3:'March' };

    let totalESI = 0;
    let totalLWF = 0;
    const earningsBreakdown = { basic: 0, hra: 0, special: 0, medical: 0, conveyance: 0, bonus: 0, overtime: 0 };

    payslipQuery.rows.forEach(row => {
        const gross = Number(row.gross_salary) || 0;
        const dsnap = row.deductions_snapshot || {};
        const esnap = row.earnings_snapshot || {};
        const pf = Number(dsnap.pf) || 0;
        const tds = Number(dsnap.tds) || 0;
        const pt = Number(dsnap.professionalTax) || 0;
        const esi = Number(dsnap.esi) || 0;
        const lwf = Number(dsnap.lwf) || 0;
        
        totalGross += gross;
        totalPF += pf;
        totalTDS += tds;
        totalPT += pt;
        totalESI += esi;
        totalLWF += lwf;

        // Month-wise TDS
        const mName = monthMap[row.pay_month];
        if (mName) monthWiseTDS[mName] = (monthWiseTDS[mName] || 0) + tds;

        // Earnings breakdown from snapshot — uses actual DB field names
        if (esnap && typeof esnap === 'object' && Object.keys(esnap).length > 0) {
            earningsBreakdown.basic     += Number(esnap.earnedBasic || 0);
            earningsBreakdown.hra       += Number(esnap.earnedHra || 0);
            earningsBreakdown.special   += Number(esnap.earnedAllowances || 0);
            earningsBreakdown.medical   += Number(esnap.earnedMedical || 0);
            earningsBreakdown.conveyance+= Number(esnap.earnedTravel || 0);
            earningsBreakdown.overtime  += Number(esnap.overtimePay || 0);
            // Add any dynamic earnings (bonus etc.)
            if (esnap.dynamicEarnings && typeof esnap.dynamicEarnings === 'object') {
                earningsBreakdown.bonus += Object.values(esnap.dynamicEarnings)
                    .reduce((sum, v) => sum + (Number(v) || 0), 0);
            }
        } else {
            // Fallback: split gross proportionally if no snapshot
            earningsBreakdown.basic     += gross * 0.40;
            earningsBreakdown.hra       += gross * 0.20;
            earningsBreakdown.special   += gross * 0.40;
        }

        const month = row.pay_month;
        if (month >= 4 && month <= 6) {
            quarters.Q1.gross += gross;
            quarters.Q1.tds += tds;
        } else if (month >= 7 && month <= 9) {
            quarters.Q2.gross += gross;
            quarters.Q2.tds += tds;
        } else if (month >= 10 && month <= 12) {
            quarters.Q3.gross += gross;
            quarters.Q3.tds += tds;
        } else {
            quarters.Q4.gross += gross;
            quarters.Q4.tds += tds;
        }
    });

    // Add previous employment data
    totalGross += previousGross;
    totalTDS += previousTds;

    // HRA Exemption Calculation
    let hraExemption = 0;
    if (rentPaid > 0 && earningsBreakdown.hra > 0) {
        const excessRent = rentPaid - (0.10 * earningsBreakdown.basic);
        const limitByCity = isMetro ? (0.50 * earningsBreakdown.basic) : (0.40 * earningsBreakdown.basic);
        if (excessRent > 0) {
            hraExemption = Math.min(earningsBreakdown.hra, excessRent, limitByCity);
        }
    }

    // Include PF from payroll in 80C
    total80C += totalPF;
    if (total80C > 150000) total80C = 150000;

    const taxResult = calculateAnnualTax({
        totalGross,
        totalPT,
        total80C,
        total80D,
        total80CCD,
        totalHomeLoanInterest,
        totalOtherIncome,
        regime,
        total80E,
        total80G,
        total80TTA,
        total80TTB,
        total80U,
        total80DD,
        total80DDB,
        hraExemption
    });

    return {
         employee: { 
             id: realEmployee.employee_code || 'N/A',
             fullName: `${realEmployee.first_name} ${realEmployee.last_name}`, 
             designation: realEmployee.designation || 'Employee',
             department: realEmployee.department || 'Technology',
             pan: realEmployee.pan_number || 'N/A',
             employmentPeriod: `${periodStart.toLocaleDateString('en-IN', {day:'2-digit',month:'short',year:'numeric'}).replace(/ /g, '-')} to 31-Mar-${startYear+1}`
         },
         company: company,
         financialYear,
         assessmentYear,
         certNo: `CERT/TDS/${startYear}/001122`,
         totalGross: totalGross,
         standardDeduction: taxResult.standardDeduction,
         totalTaxable: taxResult.finalTaxable,
         totalTDS: totalTDS,
         computedTax: taxResult.preCessTax,
         cess: taxResult.cess,
         rebate87A: taxResult.rebate87A,
         netTaxPayable: taxResult.netTaxPayable,
         totalPF: totalPF,
         totalPT: taxResult.finalPT,
         total80D: taxResult.total80D,
         totalChapterVIA: taxResult.finalChapterVIA,
         regime: regime,
         quarters,
         earningsBreakdown,
         declarations: declQuery.rows[0] || {},
         monthWiseTDS,
         declared80C: taxResult.total80C,
         declared80D: taxResult.total80D,
         declared80CCD: taxResult.total80CCD,
         homeLoanInterest: taxResult.finalHomeLoanInterest,
         otherIncome: taxResult.otherIncome,
         hraExemption: taxResult.hraExemption,
         totalESI,
         totalLWF
    };
};

const downloadOfficialForm16 = async (req, res, next) => {
    try {
        const employeeId = req.query.employeeId || (req.user && (req.user.employee_id || req.user.id));
        let financialYear = req.query.financialYear || req.query.year;
        if (financialYear && !financialYear.includes('-')) {
             financialYear = `${financialYear}-${parseInt(financialYear) + 1}`;
        }
        console.log('DEBUG FORM16:', { employeeId, financialYear, user: req.user });
        if (!employeeId || !financialYear) return res.status(400).json({ success: false, message: 'Missing parameters', debug: { employeeId, financialYear } });
        
        const data = await getForm16Data(employeeId, financialYear);
        const partBBuffer = await generateForm16PartB(data);
        
        let finalBuffer = partBBuffer;
        
        try {
            const empQuery = await pool.query('SELECT id FROM employees WHERE user_id = $1 OR id = $1', [employeeId]);
            if (empQuery.rows.length > 0) {
                const empDbId = empQuery.rows[0].id;
                const docRes = await pool.query(`
                    SELECT ed.file_path 
                    FROM employee_documents ed
                    JOIN document_types dt ON ed.document_type_id = dt.id
                    WHERE ed.employee_id = $1 AND dt.name IN ('Form 16 Part A', 'Form 16')
                    ORDER BY ed.created_at DESC LIMIT 1
                `, [empDbId]);
                
                if (docRes.rows.length > 0) {
                    const fs = require('fs');
                    const path = require('path');
                    let filePath = docRes.rows[0].file_path;
                    if (filePath.startsWith('/uploads')) {
                        filePath = path.join(process.cwd(), filePath);
                    }
                    if (fs.existsSync(filePath)) {
                        const partABuffer = fs.readFileSync(filePath);
                        const { PDFDocument } = require('pdf-lib');
                        
                        const mergedPdf = await PDFDocument.create();
                        const partADoc = await PDFDocument.load(partABuffer);
                        const partBDoc = await PDFDocument.load(partBBuffer);
                        
                        const partAPages = await mergedPdf.copyPages(partADoc, partADoc.getPageIndices());
                        partAPages.forEach(page => mergedPdf.addPage(page));
                        
                        const partBPages = await mergedPdf.copyPages(partBDoc, partBDoc.getPageIndices());
                        partBPages.forEach(page => mergedPdf.addPage(page));
                        
                        const mergedBytes = await mergedPdf.save();
                        finalBuffer = Buffer.from(mergedBytes);
                    }
                }
            }
        } catch (e) {
            console.error("PDF Merge error: ", e);
        }

        res.setHeader('Content-disposition', `attachment; filename="Form16_Official_${financialYear}.pdf"`);
        res.setHeader('Content-type', 'application/pdf');
        res.send(finalBuffer);
    } catch(err) { next(err); }
};

const downloadTaxSummary = async (req, res, next) => {
    try {
        const employeeId = req.query.employeeId || (req.user && (req.user.employee_id || req.user.id));
        let financialYear = req.query.financialYear || req.query.year;
        if (financialYear && !financialYear.includes('-')) {
             financialYear = `${financialYear}-${parseInt(financialYear) + 1}`;
        }
        if (!employeeId || !financialYear) return res.status(400).json({ success: false, message: 'Missing parameters' });
        
        const data = await getForm16Data(employeeId, financialYear);
        // generator is now async (Puppeteer) and handles response headers + send itself
        await generateTaxSummaryPDF(data, res);
    } catch(err) { next(err); }
};

const export24QData = async (req, res, next) => {
    try {
        const fy = req.query.financialYear;
        const quarter = req.query.quarter;
        if (!fy || !quarter) throw new AppError('Financial year and quarter are required', 400);
        
        let startYear = parseInt(fy.split('-')[0]);
        let months = [];
        let yearQuery = [];
        
        if (quarter === 'Q1') { months = [4, 5, 6]; yearQuery = [startYear, startYear, startYear]; }
        else if (quarter === 'Q2') { months = [7, 8, 9]; yearQuery = [startYear, startYear, startYear]; }
        else if (quarter === 'Q3') { months = [10, 11, 12]; yearQuery = [startYear, startYear, startYear]; }
        else if (quarter === 'Q4') { months = [1, 2, 3]; yearQuery = [startYear+1, startYear+1, startYear+1]; }
        
        const query = `
            SELECT DISTINCT ON (e.id, r.pay_month, r.pay_year)
                e.pan_number, 
                e.first_name || ' ' || COALESCE(e.last_name, '') as employee_name,
                r.pay_month,
                r.pay_year,
                p.gross_salary,
                COALESCE((p.deductions_snapshot->>'tds')::numeric, 0) as tds_deducted,
                r.created_at
            FROM payslips p
            JOIN payroll_runs r ON p.payroll_run_id = r.id
            JOIN employees e ON p.employee_id = e.id
            WHERE e.company_id = $1
              AND r.status IN ('processed', 'finalized')
              AND (
                (r.pay_month = $2 AND r.pay_year = $3) OR
                (r.pay_month = $4 AND r.pay_year = $5) OR
                (r.pay_month = $6 AND r.pay_year = $7)
              )
            ORDER BY e.id, r.pay_month, r.pay_year, r.created_at DESC
        `;
        const params = [
            req.user.company_id,
            months[0], yearQuery[0],
            months[1], yearQuery[1],
            months[2], yearQuery[2]
        ];
        
        const { rows } = await db.query(query, params);

        let csvData = "PAN,Employee Name,Month,Year,Date of Payment,Amount Paid,TDS Deducted\n";
        
        if (rows.length === 0) {
            csvData += "No records found for this quarter.\n";
        } else {
            rows.forEach(r => {
                const tds = Number(r.tds_deducted) || 0;
                if (tds > 0 || Number(r.gross_salary) > 0) {
                    const lastDayOfMonth = new Date(r.pay_year, r.pay_month, 0);
                    const offset = lastDayOfMonth.getTimezoneOffset() * 60000;
                    const localISOTime = (new Date(lastDayOfMonth.getTime() - offset)).toISOString().split('T')[0];
                    // Form 24Q requires dd/mm/yyyy format
                    const [year, month, day] = localISOTime.split('-');
                    const dateOfPayment = `${day}/${month}/${year}`;
                    
                    csvData += `"${r.pan_number || ''}","${r.employee_name}","${r.pay_month}","${r.pay_year}","${dateOfPayment}","${r.gross_salary}","${tds}"\n`;
                }
            });
        }
        
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="form-24q-${fy}-${quarter}.csv"`);
        res.status(200).send(csvData);
    } catch(err) { next(err); }
};

const exportMonthlyTDSData = async (req, res, next) => {
    try {
        const year = req.query.year;
        const month = req.query.month;
        if (!year || !month) throw new AppError('Year and month are required', 400);

        const query = `
            SELECT DISTINCT ON (e.id)
                e.pan_number, 
                e.first_name || ' ' || COALESCE(e.last_name, '') as employee_name,
                p.gross_salary,
                COALESCE((p.deductions_snapshot->>'tds')::numeric, 0) as tds_deducted,
                r.created_at
            FROM payslips p
            JOIN payroll_runs r ON p.payroll_run_id = r.id
            JOIN employees e ON p.employee_id = e.id
            WHERE r.pay_year = $1 AND r.pay_month = $2
              AND r.status IN ('processed', 'finalized')
              AND e.company_id = $3
            ORDER BY e.id, r.created_at DESC
        `;
        const { rows } = await db.query(query, [year, month, req.user.company_id]);

        let csvData = "PAN,Employee Name,Gross Salary,TDS Deducted\n";
        
        if (rows.length === 0) {
            csvData += "No records found for this month.\n";
        } else {
            rows.forEach(r => {
                const tds = Number(r.tds_deducted) || 0;
                if (tds > 0) {
                    csvData += `"${r.pan_number || ''}","${r.employee_name}","${r.gross_salary}","${tds}"\n`;
                }
            });
        }

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="monthly-tds-${year}-${month}.csv"`);
        res.status(200).send(csvData);
    } catch(err) { next(err); }
};

module.exports = {
    getTaxProfileAndDeclarations,
    getAllTaxDeclarations,
    saveTaxDeclarations,
    downloadOfficialForm16,
    downloadTaxSummary,
    updateTaxDeclarationStatus,
    updateDeclarationSections,
    export24QData,
    exportMonthlyTDSData
};
