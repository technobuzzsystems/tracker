const db = require('../../config/database');
const AppError = require('../../utils/AppError');

/**
 * Generate ECR File Content (EPFO standard format)
 */
exports.generateEcrText = async (payMonth, payYear, companyId, branchId) => {
  let query = `
    SELECT DISTINCT ON (e.id)
      COALESCE(e.pf_number, '') as uan,
      e.first_name || ' ' || COALESCE(e.last_name, '') as employee_name,
      COALESCE((p.earnings_snapshot->>'earnedBasic')::numeric, 0) as pf_wages,
      COALESCE((p.deductions_snapshot->>'pf')::numeric, 0) as employee_pf
    FROM payslips p
    JOIN payroll_runs r ON p.payroll_run_id = r.id
    JOIN employees e ON p.employee_id = e.id
    WHERE r.pay_month = $1 AND r.pay_year = $2 
      AND r.status IN ('processed', 'finalized')
      AND e.pf_number IS NOT NULL
    ORDER BY e.id, r.created_at DESC
  `;
  const params = [payMonth, payYear];
  
  if (companyId) {
    query += ` AND e.company_id = $3`;
    params.push(companyId);
  }

  const { rows } = await db.query(query, params);

  if (rows.length === 0) {
    return 'No PF applicable records found for this month.';
  }

  let ecrContent = '';
  // ECR v2.0 File Format (UAN#~#Member Name#~#Gross Wages#~#EPF Wages#~#EPS Wages#~#EDLI Wages#~#EE Share#~#EPS Share#~#ER Share#~#NCP Days#~#Refunds)
  rows.forEach(row => {
    const grossWages = Math.round(row.pf_wages);
    
    // Reverse-calculate the statutory EPF wages based on the actual PF deducted
    const eeShare = Math.round(row.employee_pf);
    let epfWages = Math.round(eeShare / 0.12);
    
    // Explicit cap: if PF is 1800 or more, statutory wage is 15000
    if (eeShare >= 1800) {
      epfWages = 15000;
    }

    const epsWages = Math.min(epfWages, 15000);
    const edliWages = Math.min(epfWages, 15000);
    
    const epsShare = Math.round(epsWages * 0.0833);
    const erShare = eeShare - epsShare; // Employer PF = EE PF - EPS Share
    
    // Using ECR v2.0 #~# delimiter
    ecrContent += `${row.uan}#~#${row.employee_name.trim()}#~#${grossWages}#~#${epfWages}#~#${epsWages}#~#${edliWages}#~#${eeShare}#~#${epsShare}#~#${erShare}#~#0#~#0\n`;
  });

  return ecrContent;
};

/**
 * Get PF Summary
 */
exports.getPfSummary = async (payMonth, payYear, companyId) => {
  let query = `
    SELECT DISTINCT ON (e.id)
      COALESCE((p.earnings_snapshot->>'earnedBasic')::numeric, 0) as pf_wages,
      COALESCE((p.deductions_snapshot->>'pf')::numeric, 0) as employee_pf
    FROM payslips p
    JOIN payroll_runs r ON p.payroll_run_id = r.id
    JOIN employees e ON p.employee_id = e.id
    WHERE r.pay_month = $1 AND r.pay_year = $2 
      AND r.status IN ('processed', 'finalized')
      AND e.pf_number IS NOT NULL
    ORDER BY e.id, r.created_at DESC
  `;
  const params = [payMonth, payYear];
  if (companyId) {
    query += ` AND e.company_id = $3`;
    params.push(companyId);
  }

  const { rows } = await db.query(query, params);
  
  let totalPfWages = 0;
  let totalEePf = 0;
  let totalErPf = 0;
  let totalEps = 0;

  rows.forEach(r => {
    const eePf = Number(r.employee_pf);
    let epfWages = Math.round(eePf / 0.12);
    if (eePf >= 1800) epfWages = 15000;
    
    const epsWages = Math.min(epfWages, 15000);
    const eps = Math.round(epsWages * 0.0833);
    const erPf = eePf - eps;

    totalPfWages += epfWages;
    totalEePf += eePf;
    totalEps += eps;
    totalErPf += erPf;
  });

  return {
    employeeCount: rows.length,
    totalPfWages,
    employeePf: totalEePf,
    employerPf: totalErPf,
    epsContribution: totalEps,
    totalRemittance: totalEePf + totalErPf + totalEps
  };
};

/**
 * Get PF Contribution Report (Line by line)
 */
exports.getPfContributionReport = async (payMonth, payYear, companyId) => {
  let query = `
    SELECT DISTINCT ON (e.id)
      e.employee_code,
      e.first_name || ' ' || COALESCE(e.last_name, '') as employee_name,
      COALESCE(e.pf_number, '') as uan,
      COALESCE((p.earnings_snapshot->>'earnedBasic')::numeric, 0) as pf_wages,
      COALESCE((p.deductions_snapshot->>'pf')::numeric, 0) as employee_pf
    FROM payslips p
    JOIN payroll_runs r ON p.payroll_run_id = r.id
    JOIN employees e ON p.employee_id = e.id
    WHERE r.pay_month = $1 AND r.pay_year = $2 
      AND r.status IN ('processed', 'finalized')
      AND e.pf_number IS NOT NULL
    ORDER BY e.id, r.created_at DESC
  `;
  const params = [payMonth, payYear];
  if (companyId) {
    query += ` AND e.company_id = $3`;
    params.push(companyId);
  }

  const { rows } = await db.query(query, params);
  return rows.map(r => {
    const eePf = Number(r.employee_pf);
    let epfWages = Math.round(eePf / 0.12);
    if (eePf >= 1800) epfWages = 15000;
    
    const epsWages = Math.min(epfWages, 15000);
    const eps = Math.round(epsWages * 0.0833);
    const erPf = eePf - eps;
    
    return {
      employeeCode: r.employee_code,
      employeeName: r.employee_name,
      uan: r.uan,
      pfWages: epfWages,
      employeePf: eePf,
      employerPf: erPf,
      epsContribution: eps
    };
  });
};

/**
 * Create Challan History
 */
exports.createChallanHistory = async (data, userCtx) => {
  const query = `
    INSERT INTO challan_history (wage_month, trrn, amount, payment_date, company_id, branch_id, created_by, updated_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $7)
    RETURNING *
  `;
  const values = [
    data.wage_month || data.wageMonth,
    data.trrn,
    data.amount,
    data.payment_date || data.paymentDate,
    userCtx?.company_id || userCtx?.companyId || null,
    userCtx?.branch_id || userCtx?.branchId || null,
    userCtx?.id || userCtx?.userId || null
  ];

  const { rows } = await db.query(query, values);
  return rows[0];
};

/**
 * Get Challan History
 */
exports.getChallanHistory = async (userCtx) => {
  let query = `SELECT * FROM challan_history WHERE 1=1`;
  const params = [];
  
  const companyId = userCtx?.company_id || userCtx?.companyId;
  if (companyId) {
    query += ` AND company_id = $1`;
    params.push(companyId);
  }
  
  query += ` ORDER BY created_at DESC`;
  const { rows } = await db.query(query, params);
  return rows;
};
