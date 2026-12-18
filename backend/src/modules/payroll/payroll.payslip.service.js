const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const pdfGenerator = require('./payslip.pdf.generator');
const settingsService = require('../settings/settings.service');
const { isSuperAdmin, isBranchAdmin } = require('../../utils/roleUtils');

const resolveRole = (userCtx) => userCtx?.roleName || userCtx?.role || '';
const resolveCompanyId = (userCtx) => userCtx?.companyId || userCtx?.company_id || null;
const resolveBranchId = (userCtx) => userCtx?.branchId || userCtx?.branch_id || null;

const numberToWords = (num) => {
  if (!num || num === 0) return 'Zero Rupees Only';
  const a = ['','One ','Two ','Three ','Four ', 'Five ','Six ','Seven ','Eight ','Nine ','Ten ','Eleven ','Twelve ','Thirteen ','Fourteen ','Fifteen ','Sixteen ','Seventeen ','Eighteen ','Nineteen '];
  const b = ['', '', 'Twenty','Thirty','Forty','Fifty', 'Sixty','Seventy','Eighty','Ninety'];

  const inWords = (n) => {
    let str = '';
    if (n > 9999999) { str += inWords(Math.floor(n / 10000000)) + 'Crore '; n %= 10000000; }
    if (n > 99999) { str += inWords(Math.floor(n / 100000)) + 'Lakh '; n %= 100000; }
    if (n > 999) { str += inWords(Math.floor(n / 1000)) + 'Thousand '; n %= 1000; }
    if (n > 99) { str += inWords(Math.floor(n / 100)) + 'Hundred '; n %= 100; }
    if (n > 0) {
      if (str !== '') str += 'and ';
      if (n < 20) str += a[n];
      else {
        str += b[Math.floor(n / 10)];
        if (n % 10 > 0) str += ' ' + a[n % 10];
        else str += ' ';
      }
    }
    return str;
  };
  return inWords(Math.floor(num)).trim() + ' Rupees Only';
};

const getAttendanceMetrics = (row, snap = {}) => {
  const workingDays = Number(row.working_days) || 0;
  const presentDays = Number(row.present_days) || 0;
  const paidLeaveDays = snap.paidLeaveDays !== undefined ? Number(snap.paidLeaveDays) : (Number(row.paid_leave_days) || 0);
  const rawUnpaid = snap.unpaidLeaveDays !== undefined ? Number(snap.unpaidLeaveDays) : (Number(row.unpaid_leave_days) || 0);
  const rawLop = snap.lopDays !== undefined ? Number(snap.lopDays) : (Number(row.lop_days) || 0);
  // Use snap.payableDays or calculate from workingDays and rawLop
  const payableDays = snap.payableDays !== undefined ? Number(snap.payableDays) : (workingDays - rawLop);
  const totalDeductedDays = Math.max(0, workingDays - payableDays);
  
  let unpaidLeaveDays = rawUnpaid;
  let halfDays = Number(snap.halfDays || snap.half_days || 0);
  
  if (unpaidLeaveDays === 0 && halfDays === 0 && totalDeductedDays > 0) {
    // If the database has no breakdown, we infer it:
    // Every deducted day can be assumed as an unpaid leave.
    unpaidLeaveDays = totalDeductedDays;
  } else if (halfDays === 0 && totalDeductedDays > rawUnpaid) {
    const halfDayDeducted = totalDeductedDays - rawUnpaid;
    halfDays = Math.max(0, Math.round(halfDayDeducted * 2));
  }

  return {
    workingDays,
    presentDays,
    paidLeaveDays,
    unpaidLeaveDays,
    halfDays,
    lopDays: rawLop,
    payableDays,
    overtimeHours: snap.overtimeHours ?? 0,
  };
};

/**
 * Shape DB row to flat API structure (for list endpoint)
 */
const shapePayslip = (row) => {
  const snap = row.earnings_snapshot || {};
  const dsnap = row.deductions_snapshot || {};
  const att = getAttendanceMetrics(row, snap);
  
  const grossSalary = Number(row.gross_salary);
  let esi = dsnap.esi ?? null;
  
  const pf = dsnap.pf ?? null;
  const pt = dsnap.professionalTax ?? null;
  
  let dynamicTotalDeductions = Number(row.total_deductions);
  let dynamicNetSalary = Number(row.net_salary);
  
  return {
    payslipId:       row.id,
    payrollRunId:    row.payroll_run_id,
    employeeId:      row.employee_id,
    employeeCode:    row.employee_code,
    employeeName:    `${row.first_name || ''} ${row.last_name || ''}`.trim(),
    firstName:       row.first_name || null,
    lastName:        row.last_name || null,
    department:      row.department_name || null,
    designation:     row.designation_title || null,
    salaryType:      row.salary_type_snapshot,

    // Attendance snapshot
    workingDays:     att.workingDays,
    presentDays:     att.presentDays,
    paidLeaveDays:   att.paidLeaveDays,
    unpaidLeaveDays: att.unpaidLeaveDays,
    halfDays:        att.halfDays,
    lopDays:         att.lopDays,
    payableDays:     att.payableDays,
    overtimeHours:   att.overtimeHours,

    // Earnings (from earnings_snapshot — persisted, immutable)
    basic:            Number(row.base_salary_snapshot),
    fixedGross:       snap.fixedGross       ?? null,
    earnedBasic:      snap.earnedBasic      ?? null,
    earnedHra:        snap.earnedHra        ?? null,
    earnedAllowances: snap.earnedAllowances ?? null,
    earnedMedical:    snap.earnedMedical    ?? 0,
    earnedTravel:     snap.earnedTravel     ?? 0,
    overtimePay:      snap.overtimePay      ?? 0,
    grossSalary:      Number(row.gross_salary),

    // Deductions (from earnings_snapshot)
    pf:              dsnap.pf              ?? null,
    esi:             esi,
    professionalTax: dsnap.professionalTax ?? null,
    tds:             dsnap.tds             ?? null,
    lopDeduction:    Number(row.lop_deduction),

    // Totals
    totalDeductions: dynamicTotalDeductions,
    netSalary:       dynamicNetSalary,

    // Metadata
    status:          row.status,
    generatedAt:     row.generated_at,
    createdAt:       row.created_at,
  };
};

/**
 * Get all payslips with pagination and filtering
 */
exports.getAllPayslips = async (query, userCtx) => {
  const {
    page = 1,
    limit = 10,
    payrollRunId,
    employeeId,
    departmentId,
    search,
    sortBy = 'created_at',
    sortOrder = 'desc'
  } = query;

  const offset = (page - 1) * limit;
  const maxLimit = Math.min(limit, 100);

  const values = [];
  let paramCount = 1;

  const conditions = ['p.deleted_at IS NULL'];

  if (userCtx && !isSuperAdmin(resolveRole(userCtx))) {
    const companyId = resolveCompanyId(userCtx);
    if (companyId) {
      conditions.push(`p.company_id = $${paramCount}`);
      values.push(companyId);
      paramCount++;
    }
    const branchId = resolveBranchId(userCtx);
    if (isBranchAdmin(resolveRole(userCtx)) && branchId) {
      conditions.push(`p.branch_id = $${paramCount}`);
      values.push(branchId);
      paramCount++;
    }
  } else if (query.companyId) {
    conditions.push(`p.company_id = $${paramCount}`);
    values.push(query.companyId);
    paramCount++;
  }

  if (payrollRunId) {
    conditions.push(`p.payroll_run_id = $${paramCount}`);
    values.push(payrollRunId);
    paramCount++;
  }

  if (employeeId) {
    conditions.push(`p.employee_id = $${paramCount}`);
    values.push(employeeId);
    paramCount++;
  }

  if (departmentId) {
    conditions.push(`e.department_id = $${paramCount}`);
    values.push(departmentId);
    paramCount++;
  }

  if (search) {
    conditions.push(
      `(e.first_name ILIKE $${paramCount} OR e.last_name ILIKE $${paramCount} OR e.employee_code ILIKE $${paramCount})`
    );
    values.push(`%${search}%`);
    paramCount++;
  }

  const whereClause = 'WHERE ' + conditions.join(' AND ');

  const allowedSortColumns = {
    created_at:    'p.created_at',
    employee_code: 'e.employee_code',
    employee_name: 'e.first_name',
    gross_salary:  'p.gross_salary',
    net_salary:    'p.net_salary',
  };

  const orderByColumn  = allowedSortColumns[sortBy] || 'p.created_at';
  const orderDirection = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const countQuery = `
    SELECT COUNT(*) as total
    FROM payslips p
    JOIN employees e ON p.employee_id = e.id
    ${whereClause}
  `;

  const dataQuery = `
    SELECT
      p.id, p.payroll_run_id, p.employee_id,
      p.salary_type_snapshot, p.base_salary_snapshot,
      p.working_days, p.present_days, p.paid_leave_days, p.unpaid_leave_days, p.lop_days,
      p.gross_salary, p.lop_deduction, p.total_deductions, p.net_salary,
      p.status, p.generated_at, p.created_at, p.earnings_snapshot, p.deductions_snapshot,
      e.employee_code, e.first_name, e.last_name,
      d.name AS department_name,
      des.title AS designation_title
    FROM payslips p
    JOIN employees e ON p.employee_id = e.id
    LEFT JOIN departments d ON e.department_id = d.id
    LEFT JOIN designations des ON e.designation_id = des.id
    ${whereClause}
    ORDER BY ${orderByColumn} ${orderDirection}
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;

  values.push(maxLimit, offset);

  const [countResult, dataResult] = await Promise.all([
    db.query(countQuery, values.slice(0, paramCount - 1)),
    db.query(dataQuery, values)
  ]);

  const total      = parseInt(countResult.rows[0].total, 10);
  const totalPages = Math.ceil(total / maxLimit);

  return {
    payslips: dataResult.rows.map(shapePayslip),
    pagination: {
      page: parseInt(page, 10),
      limit: maxLimit,
      total,
      totalPages
    }
  };
};

/**
 * Get detailed payslip view by ID
 */
exports.getPayslipById = async (id, userCtx) => {
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    throw new AppError('Payslip not found', 404);
  }

  const values = [id];
  const conditions = ['p.id = $1', 'p.deleted_at IS NULL'];

  if (userCtx && !isSuperAdmin(resolveRole(userCtx))) {
    const roleNorm = resolveRole(userCtx).trim().toUpperCase().replace(/[\s-]+/g, '_');
    const companyId = resolveCompanyId(userCtx);
    if (companyId) {
      values.push(companyId);
      conditions.push(`(p.company_id = $${values.length} OR e.company_id = $${values.length})`);
    }
    const branchId = resolveBranchId(userCtx);
    if (isBranchAdmin(roleNorm) && branchId) {
      values.push(branchId);
      conditions.push(`(p.branch_id = $${values.length} OR e.branch_id = $${values.length})`);
    }
  }

  const query = `
    SELECT
      p.id AS payslip_id, p.payroll_run_id, p.employee_id, p.company_id,
      p.salary_type_snapshot, p.base_salary_snapshot,
      p.working_days, p.present_days, p.paid_leave_days, p.unpaid_leave_days, p.lop_days,
      p.gross_salary, p.lop_deduction, p.total_deductions, p.net_salary,
      p.status AS payslip_status, p.generated_at, p.created_at,
      p.earnings_snapshot, p.deductions_snapshot,
      pr.pay_month, pr.pay_year,
      pr.period_start::text AS period_start,
      pr.period_end::text AS period_end,
      pr.status AS run_status,
      e.employee_code, e.first_name, e.last_name,
      d.name AS department_name,
      des.title AS designation_title,
      c.name AS company_name, c.logo_url AS company_logo, c.address AS company_address,
      c.contact_email AS company_email, c.contact_phone AS company_phone
    FROM payslips p
    JOIN payroll_runs pr ON p.payroll_run_id = pr.id
    JOIN employees e ON p.employee_id = e.id
    LEFT JOIN departments d ON e.department_id = d.id
    LEFT JOIN designations des ON e.designation_id = des.id
    LEFT JOIN companies c ON p.company_id = c.id
    WHERE ${conditions.join(' AND ')}
  `;

  const { rows } = await db.query(query, values);

  if (rows.length === 0) {
    throw new AppError('Payslip not found', 404);
  }

  const row  = rows[0];
  const companySettings = await settingsService.getCompanySettings(row.company_id);
  const snap = row.earnings_snapshot || {};
  const dsnap = row.deductions_snapshot || {};
  const att  = getAttendanceMetrics(row, snap);

  const basic        = Number(row.base_salary_snapshot);
  
  // Dynamically reverse-calculate fixed allowances for old payslips that lack them
  const ratio = (att.payableDays > 0 && att.workingDays > 0) ? (att.workingDays / att.payableDays) : 1;
  
  const fixedHra     = snap.fixedHra       ?? (snap.earnedHra ? Math.round(snap.earnedHra * ratio) : null);
  const fixedAllow   = snap.fixedAllowances ?? (snap.earnedAllowances ? Math.round(snap.earnedAllowances * ratio) : null);
  const fixedMedical = snap.fixedMedical    ?? (snap.earnedMedical ? Math.round(snap.earnedMedical * ratio) : 0);
  const fixedTravel  = snap.fixedTravel     ?? (snap.earnedTravel ? Math.round(snap.earnedTravel * ratio) : 0);
  const fixedGross   = snap.fixedGross      ?? (basic + (fixedHra || 0) + (fixedAllow || 0) + (fixedMedical || 0) + (fixedTravel || 0));

  const earnedBasic  = snap.earnedBasic      ?? null;
  const earnedHra    = snap.earnedHra        ?? null;
  const earnedAllow  = snap.earnedAllowances ?? null;
  const earnedMed    = snap.earnedMedical    ?? 0;
  const earnedTrv    = snap.earnedTravel     ?? 0;
  const overtimePay  = snap.overtimePay      ?? 0;
  const grossSalary  = Number(row.gross_salary);

  const pf              = dsnap.pf              ?? snap.pf              ?? null;
  let esi               = dsnap.esi             ?? snap.esi             ?? null;
  const professionalTax = dsnap.professionalTax ?? snap.professionalTax ?? null;
  const tds             = dsnap.tds             ?? snap.tds             ?? null;
  const lopDeduction    = Number(row.lop_deduction);
  
  let totalDeductions = Number(row.total_deductions);
  let netSalary = Number(row.net_salary);
  
  // Fetch salary components to resolve names for dynamic earnings/deductions
  const { rows: compRows } = await db.query('SELECT id, name, type FROM salary_components');
  const compMap = {};
  const trackingSet = new Set();
  compRows.forEach(r => {
    compMap[r.id] = r.name;
    if (r.type === 'tracking') trackingSet.add(r.id);
  });

  const resolveDynamics = (obj) => {
    return Object.entries(obj || {})
      .filter(([id]) => !trackingSet.has(id)) // Exclude tracking components
      .map(([id, amount]) => {
        const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        return {
          id,
          name: isUUID ? (compMap[id] || 'Deleted Component') : id,
          amount: Number(amount)
        };
      })
      .filter(item => item.amount > 0); // Exclude zero amounts
  };

  const responseData = {
    company: {
      name:         row.company_name    || 'Company Name',
      logo_url:     row.company_logo    || null,
      address:      companySettings.company_address || row.company_address || null,
      email:        companySettings.company_email || row.company_email   || null,
      phone:        companySettings.company_phone || row.company_phone   || null,
      pan_no:       companySettings.company_pan || null,
      currency:     'INR',
      payrollCycle: 'monthly',
    },
    employee: {
      employeeId:   row.employee_id,
      employeeCode: row.employee_code,
      firstName:    row.first_name,
      lastName:     row.last_name,
      fullName:     `${row.first_name} ${row.last_name}`,
      department:   row.department_name  || null,
      designation:  row.designation_title || null,
      salaryType:   row.salary_type_snapshot,
    },
    period: {
      payMonth:         row.pay_month,
      payYear:          row.pay_year,
      periodStart:      row.period_start,
      periodEnd:        row.period_end,
      payrollRunId:     row.payroll_run_id,
      payrollRunStatus: row.run_status,
    },
    attendance: att,
    earnings: {
      basic,
      fixedHra,
      fixedAllowances: fixedAllow,
      fixedMedical,
      fixedTravel,
      hra:             earnedHra,
      allowances:      earnedAllow,
      fixedGross,
      earnedBasic,
      earnedHra,
      earnedAllowances: earnedAllow,
      earnedMedical:    earnedMed,
      earnedTravel:     earnedTrv,
      overtimeHours:    att.overtimeHours,
      overtimeRate:     snap.overtimeRate ?? 0,
      overtimePay,
      grossSalary,
      dynamicEarnings:  snap.dynamicEarnings || {},
      dynamicEarningsResolved: resolveDynamics(snap.dynamicEarnings),
    },
    deductions: {
      pf,
      esi,
      professionalTax,
      tds,
      lopDeduction,
      totalDeductions,
      dynamicDeductions: dsnap.dynamicDeductions || snap.dynamicDeductions || {},
      dynamicDeductionsResolved: resolveDynamics(dsnap.dynamicDeductions || snap.dynamicDeductions),
    },
    netSalary,
    amountInWords: numberToWords(netSalary),
    payslip: {
      payslipId:   row.payslip_id,
      status:      row.payslip_status,
      generatedAt: row.generated_at,
      createdAt:   row.created_at,
    },
  };

  // Fetch Payslip Display Settings
  try {
    let { rows: settingsRows } = await db.query('SELECT * FROM payslip_display_settings WHERE company_id = $1', [row.company_id]);
    
    // Fallback to global default if company-specific settings do not exist
    if (settingsRows.length === 0) {
      const { rows: globalRows } = await db.query('SELECT * FROM payslip_display_settings WHERE company_id IS NULL');
      settingsRows = globalRows;
    }
    
    const settings = settingsRows[0] || {};
    
    // Apply masks (set to undefined to explicitly hide, 0 means show as zero)
    if (settings.show_basic === false) responseData.earnings.basic = undefined;
    if (settings.show_hra === false) { responseData.earnings.fixedHra = undefined; responseData.earnings.hra = undefined; responseData.earnings.earnedHra = undefined; }
    if (settings.show_medical === false) { responseData.earnings.fixedMedical = undefined; responseData.earnings.earnedMedical = undefined; }
    if (settings.show_travel === false) { responseData.earnings.fixedTravel = undefined; responseData.earnings.earnedTravel = undefined; }
    if (settings.show_other_allowances === false) { responseData.earnings.fixedAllowances = undefined; responseData.earnings.allowances = undefined; responseData.earnings.earnedAllowances = undefined; }
    if (settings.show_overtime === false) { responseData.earnings.overtimePay = undefined; responseData.earnings.overtimeHours = undefined; }
    if (settings.show_gross === false) { responseData.earnings.fixedGross = undefined; responseData.earnings.grossSalary = undefined; }
    
    if (settings.show_pf === false) responseData.deductions.pf = undefined;
    if (settings.show_esi === false) responseData.deductions.esi = undefined;
    if (settings.show_professional_tax === false) responseData.deductions.professionalTax = undefined;
    if (settings.show_unpaid_leaves === false) responseData.deductions.lopDeduction = undefined;
    if (settings.show_total_deductions === false) responseData.deductions.totalDeductions = undefined;
    
    // Mask custom dynamic components
    if (settings.custom_settings) {
      // 1. Filter resolved arrays
      responseData.earnings.dynamicEarningsResolved = responseData.earnings.dynamicEarningsResolved.filter(
        item => settings.custom_settings[item.id] !== false
      );
      
      responseData.deductions.dynamicDeductionsResolved = responseData.deductions.dynamicDeductionsResolved.filter(
        item => settings.custom_settings[item.id] !== false
      );

      // 2. Remove from raw maps (frontend relies on this)
      if (responseData.earnings.dynamicEarnings) {
        Object.keys(responseData.earnings.dynamicEarnings).forEach(id => {
          if (settings.custom_settings[id] === false) {
            delete responseData.earnings.dynamicEarnings[id];
          }
        });
      }
      
      if (responseData.deductions.dynamicDeductions) {
        Object.keys(responseData.deductions.dynamicDeductions).forEach(id => {
          if (settings.custom_settings[id] === false) {
            delete responseData.deductions.dynamicDeductions[id];
          }
        });
      }
    }
    
  } catch (e) {
    console.error('Error fetching payslip settings', e);
  }
  
  return responseData;
};

/**
 * Download payslip PDF by ID
 */
exports.getPayslipPdf = async (id, userCtx) => {
  const payslipData = await this.getPayslipById(id, userCtx);
  return await pdfGenerator.generatePayslipPdf(payslipData);
};
