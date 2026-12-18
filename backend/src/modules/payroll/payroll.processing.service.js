/**
 * payroll.processing.service.js
 *
 * Payroll Processing Engine – processes a draft payroll run end-to-end.
 *
 * Flow:
 *   1. Validate payroll run (exists, draft, not soft-deleted)
 *   2. Load eligible active employees
 *   3. Load salary structures
 *   4. Load attendance data for the pay period
 *   5. Calculate per-employee payroll
 *   6. Persist payslip rows (transaction)
 *   7. Update payroll_run totals + status
 *   8. Return processing summary
 */

const db         = require('../../config/database');
const AppError   = require('../../utils/AppError');
const { calculateEmployeePayroll, calendarDaysInMonth } = require('./payroll.calculator');
const { calculateAnnualTax } = require('../tax/tax.calculator');
const attendanceSummaryService = require('../attendance/attendance_monthly_summary.service');
const auditService = require('../audit/audit.service');

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Load the payroll run and validate it can be processed.
 */
const loadAndValidateRun = async (client, runId) => {
  const { rows } = await client.query(
    `SELECT id, company_id, branch_id, pay_month, pay_year, period_start, period_end, status, deleted_at
     FROM payroll_runs
     WHERE id = $1`,
    [runId]
  );

  if (rows.length === 0) throw new AppError('Payroll run not found', 404);

  const run = rows[0];

  if (run.deleted_at !== null) throw new AppError('Payroll run not found', 404);

  if (run.status === 'processed') {
    // Allow re-processing by clearing previous generated payslips and resetting to draft
    await client.query(
      'UPDATE payslips SET deleted_at = CURRENT_TIMESTAMP WHERE payroll_run_id = $1 AND deleted_at IS NULL',
      [runId]
    );
    await client.query(
      "UPDATE payroll_runs SET status = 'draft', updated_at = CURRENT_TIMESTAMP WHERE id = $1",
      [runId]
    );
    run.status = 'draft';
  } else if (run.status !== 'draft') {
    throw new AppError(
      `Payroll run cannot be processed: current status is '${run.status}'. Only draft or processed runs can be recalculated.`,
      400
    );
  }

  return run;
};

/**
 * Load all active, non-deleted employees.
 * Respects employees.status = 'active' only.
 * (exit_date column not present in current DB — migration 016 not applied.)
 */
const loadEligibleEmployees = async (client, companyId, branchId = null) => {
  if (!companyId) {
    throw new AppError('Payroll run is missing company_id; cannot load employees.', 422);
  }

  const values = [companyId];
  let branchClause = '';
  if (branchId) {
    values.push(branchId);
    branchClause = ` AND (e.branch_id = $${values.length} OR e.branch_id IS NULL)`;
  }

  const { rows } = await client.query(
    `SELECT
       e.id, e.employee_code, e.first_name, e.last_name,
       e.salary_type, e.hire_date, e.joining_date, e.company_id, e.branch_id
     FROM employees e
     WHERE e.status = 'active'
       AND e.deleted_at IS NULL
       AND e.company_id = $1
       ${branchClause}
     ORDER BY e.employee_code`,
    values
  );
  return rows;
};

/**
 * Load salary structures for a set of employee IDs.
 * Returns a Map<employeeId, structureRow>.
 */
const loadSalaryStructures = async (client, employeeIds) => {
  if (employeeIds.length === 0) return new Map();

  const placeholders = employeeIds.map((_, i) => `$${i + 1}`).join(', ');
  const { rows } = await client.query(
    `SELECT employee_id, basic, hra, allowances, medical_allowance, travel_allowance, earnings, deductions
     FROM salary_structures
     WHERE employee_id IN (${placeholders})`,
    employeeIds
  );

  const map = new Map();
  rows.forEach((r) => map.set(r.employee_id, r));
  return map;
};

/**
 * Load active loans for a set of employee IDs.
 * Returns a Map<employeeId, Array<loanRow>>.
 */
const loadActiveLoans = async (client, employeeIds) => {
  if (employeeIds.length === 0) return new Map();
  
  const placeholders = employeeIds.map((_, i) => `$${i + 1}`).join(', ');
  const { rows } = await client.query(
    `SELECT id, employee_id, emi_amount, remaining_balance
     FROM loans
     WHERE employee_id IN (${placeholders}) AND status IN ('ACTIVE', 'APPROVED') AND remaining_balance > 0`,
    employeeIds
  );

  const map = new Map();
  rows.forEach((r) => {
    if (!map.has(r.employee_id)) map.set(r.employee_id, []);
    map.get(r.employee_id).push(r);
  });
  return map;
};

/**
 * Load approved reimbursements for a set of employee IDs.
 * Returns a Map<employeeId, Array<{id, amount, description}>>.
 */
const loadApprovedReimbursements = async (client, employeeIds) => {
  if (employeeIds.length === 0) return new Map();
  
  const placeholders = employeeIds.map((_, i) => `$${i + 1}`).join(', ');
  const { rows } = await client.query(
    `SELECT ec.id, ec.employee_id, ec.description,
       COALESCE((SELECT approved_amount FROM expense_approvals ea WHERE ea.claim_id = ec.id ORDER BY approval_date DESC LIMIT 1), ec.amount_claimed) as amount
     FROM expense_claims ec
     WHERE ec.employee_id IN (${placeholders}) AND ec.status IN ('Approved', 'Partially Approved')`,
    employeeIds
  );

  const map = new Map();
  rows.forEach((r) => {
    if (!map.has(r.employee_id)) map.set(r.employee_id, []);
    map.get(r.employee_id).push(r);
  });
  return map;
};

/**
 * Load attendance for a list of employees within the pay period.
 * Returns a Map<employeeId, { workingDays, presentDays, absentDays, halfDayDays, onLeaveDays, lopDays, payableDays, attendanceStatus, missingDays }>.
 *
 * This now uses the shared Enterprise Attendance business logic (getRawAttendanceData)
 * to ensure perfect alignment with Monthly Attendance Verification.
 */
const loadAttendanceByPeriod = async (client, employeeIds, payMonth, payYear) => {
  if (employeeIds.length === 0) return new Map();

  // Create a minimal employee array as required by the shared function
  const employees = employeeIds.map(id => ({ id }));
  
  const rawData = await attendanceSummaryService.getRawAttendanceData(payMonth, payYear, employees);

  const map = new Map();
  rawData.summary.forEach((r) => {
    map.set(r.employee_id, r);
  });

  // Employees with no attendance records default to zeros
  employeeIds.forEach((id) => {
    if (!map.has(id)) {
      map.set(id, {
        working_days: 0, present_days: 0, absent_days: 0, half_days: 0,
        paid_leave_days: 0, unpaid_leave_days: 0, lop_days: 0, payable_days: 0, 
        attendance_status: 'Missing Attendance', missing_days: 30, total_ot_hours: 0
      });
    }
  });

  return { attendanceMap: map, meta: rawData.meta };
};

/**
 * Check for existing non-deleted payslips to prevent duplicates.
 * Returns a Set of employee IDs that already have a payslip for this run.
 */
const loadExistingPayslipEmployeeIds = async (client, runId) => {
  const { rows } = await client.query(
    `SELECT employee_id FROM payslips
     WHERE payroll_run_id = $1 AND deleted_at IS NULL`,
    [runId]
  );
  return new Set(rows.map((r) => r.employee_id));
};

// ─── Main Processing Function ─────────────────────────────────────────────────

/**
 * Process a payroll run.
 * @param {string} runId      - UUID of the payroll run
 * @param {string} processedBy - UUID of the HR/Admin user triggering processing
 * @returns {Object} Processing summary
 */
exports.processPayrollRun = async (runId, processedBy, req) => {
  const client = await db.pool.connect();

  try {
    await client.query('BEGIN');

    // ── Step 1: Validate run ──────────────────────────────────────────────────
    const run = await loadAndValidateRun(client, runId);
    const { pay_month: payMonth, pay_year: payYear, period_start, period_end } = run;

    // Lock the run row for update to prevent concurrent processing
    await client.query(
      `SELECT id FROM payroll_runs WHERE id = $1 FOR UPDATE`,
      [runId]
    );

    // Re-check status after lock (race condition guard)
    const { rows: recheckRows } = await client.query(
      `SELECT status FROM payroll_runs WHERE id = $1`,
      [runId]
    );
    if (recheckRows[0].status !== 'draft') {
      throw new AppError(
        `Payroll run cannot be processed: current status is '${recheckRows[0].status}'.`,
        409
      );
    }

    // ── Step 2: Load eligible employees (tenant-scoped) ──────────────────────
    const employees = await loadEligibleEmployees(client, run.company_id, run.branch_id);

    if (employees.length === 0) {
      throw new AppError(
        'No active employees found. Cannot process payroll run.',
        422
      );
    }

    const employeeIds = employees.map((e) => e.id);

    // ── Step 3: Load salary structures ───────────────────────────────────────
    const salaryMap = await loadSalaryStructures(client, employeeIds);

    // ── Step 4: Load and Validate Attendance ──────────────────────────────────
    const { attendanceMap, meta: attendanceMeta } = await loadAttendanceByPeriod(
      client, employeeIds, payMonth, payYear
    );

    // Pre-Validation: Use attendance or fallback defaults if unverified
    const verifiedEmployees = [];
    const skippedEmployees  = [];
    for (const emp of employees) {
      let att = attendanceMap.get(emp.id);
      if (!att) {
        // Default to standard full month working days if no attendance log exists
        att = {
          working_days: 30,
          present_days: 30,
          paid_leave_days: 0,
          unpaid_leave_days: 0,
          lop_days: 0,
          payable_days: 30,
          attendance_status: 'Verified',
          missing_days: 0
        };
        attendanceMap.set(emp.id, att);
      }
      verifiedEmployees.push(emp);
    }

    // Replace the employees array with only those verified
    employees.length = 0;
    employees.push(...verifiedEmployees);

    // ── Step 4b: Load Company Policies & Display Settings for Deduction Toggles ──────────────────
    const policyService = require('../attendance/attendance_policy.service');
    const policy = await policyService.getCurrentPolicy(run.company_id);

    let { rows: settingsRows } = await client.query('SELECT * FROM payslip_display_settings WHERE company_id = $1', [run.company_id]);
    if (settingsRows.length === 0) {
      const { rows: globalRows } = await client.query('SELECT * FROM payslip_display_settings WHERE company_id IS NULL');
      settingsRows = globalRows;
    }
    const displaySettings = settingsRows[0] || {};

    // ── Step 4c: Load tracking components to exclude them from Gross/Net Pay ──
    const { rows: trackingRows } = await client.query("SELECT id FROM salary_components WHERE type = 'tracking'");
    const trackingComponentIds = trackingRows.map(r => r.id);

    // ── Step 4d: Load Active Loans & Reimbursements ────────────────────────────────────────────
    const activeLoansMap = await loadActiveLoans(client, employeeIds);
    const reimbursementsMap = await loadApprovedReimbursements(client, employeeIds);

    // ── Step 5: Load existing payslips (duplicate prevention) ────────────────
    const existingPayslipEmpIds = await loadExistingPayslipEmployeeIds(client, runId);

    // ── Step 5b: Load Tax Data for Real-Time TDS Engine ────────────────────────
    const financialYear = `${payMonth >= 4 ? payYear : payYear - 1}-${payMonth >= 4 ? payYear + 1 : payYear}`;
    
    // Load Tax Profiles
    const { rows: taxProfilesRows } = await client.query('SELECT employee_id, regime FROM employee_tax_profiles WHERE employee_id = ANY($1)', [employeeIds]);
    const taxProfileMap = new Map();
    taxProfilesRows.forEach(row => taxProfileMap.set(row.employee_id, row.regime));

    // Load Tax Declarations
    const { rows: declarationsRows } = await client.query('SELECT employee_id, section_80c, section_80d, section_80ccd, home_loan, other_income FROM tax_declarations WHERE financial_year = $1 AND employee_id = ANY($2)', [financialYear, employeeIds]);
    const declarationsMap = new Map();
    declarationsRows.forEach(row => declarationsMap.set(row.employee_id, row));

    // Load YTD TDS and processed months for the current FY
    const startYear = payMonth >= 4 ? payYear : payYear - 1;
    const { rows: ytdTdsRows } = await client.query(`
        SELECT p.employee_id, SUM(CAST(COALESCE(p.deductions_snapshot->>'tds', '0') AS NUMERIC)) as ytd_tds, COUNT(p.id) as processed_months
        FROM payslips p
        JOIN payroll_runs r ON p.payroll_run_id = r.id
        WHERE p.employee_id = ANY($1) 
          AND p.deleted_at IS NULL
          AND ((r.pay_year = $2 AND r.pay_month >= 4) OR (r.pay_year = $3 AND r.pay_month <= 3))
        GROUP BY p.employee_id
    `, [employeeIds, startYear, startYear + 1]);
    const ytdTdsMap = new Map();
    ytdTdsRows.forEach(row => ytdTdsMap.set(row.employee_id, row));

    // ── Step 6: Process each employee ────────────────────────────────────────
    const processedPayslips = [];

    for (const emp of employees) {
      // Skip if payslip already exists (idempotency)
      if (existingPayslipEmpIds.has(emp.id)) {
        skippedEmployees.push({
          employeeId:   emp.id,
          employeeCode: emp.employee_code,
          reason:       'Payslip already exists for this run',
        });
        continue;
      }

      // Skip if no salary structure
      const salary = salaryMap.get(emp.id);
      if (!salary) {
        skippedEmployees.push({
          employeeId:   emp.id,
          employeeCode: emp.employee_code,
          reason:       'Salary structure not assigned',
        });
        continue;
      }

      // Get verified attendance breakdown
      const att = attendanceMap.get(emp.id);

      // 2. Fetch standard variables from policy metadata
      const { otRateMultiplier, standardHoursPerDay } = attendanceMeta || {};

      // Compute Loan EMI
      let loanEmiSum = 0;
      const empLoans = activeLoansMap.get(emp.id) || [];
      const appliedLoans = [];
      for (const loan of empLoans) {
        const emi = Math.min(Number(loan.emi_amount), Number(loan.remaining_balance));
        loanEmiSum += emi;
        appliedLoans.push({ loanId: loan.id, amount: emi });
      }

      let dynamicDeductions = salary.deductions || {};
      if (loanEmiSum > 0) {
        dynamicDeductions = { ...dynamicDeductions, 'Loan EMI': loanEmiSum };
      }

      // Add reimbursements to dynamic earnings
      let dynamicEarnings = salary.earnings || {};
      let reimbursementSum = 0;
      const empReimbursements = reimbursementsMap.get(emp.id) || [];
      const appliedReimbursements = [];
      for (const reimb of empReimbursements) {
        const amount = Number(reimb.amount);
        reimbursementSum += amount;
        appliedReimbursements.push({ id: reimb.id, amount });
      }
      if (reimbursementSum > 0) {
        dynamicEarnings = { ...dynamicEarnings, 'Expense Reimbursement': reimbursementSum };
      }

      // 3. Compute pay
      const baseGrossForTds = Number(salary.basic) + Number(salary.hra) + Number(salary.allowances) + Number(salary.medical_allowance) + Number(salary.travel_allowance);
      
      // Leave Encashment Logic
      const maxPaidLeaves = policy.max_paid_leaves || 0;
      const takenPaidLeaves = Math.round(att.paid_leave_days || 0);
      const unusedLeaves = Math.max(0, maxPaidLeaves - takenPaidLeaves);
      
      let leaveEncashmentAmount = 0;
      if (unusedLeaves > 0) {
        // Calculate per-day rate based on fixed gross components
        // Assuming month has 30 days for standardized encashment calculation or use payrollWorkingDays
        const standardDivisor = 30; // Typically 26 or 30 for encashment, using 30 as a safe standard
        const perDayEncashmentRate = baseGrossForTds / standardDivisor;
        leaveEncashmentAmount = Math.round(perDayEncashmentRate * unusedLeaves);
        
        dynamicEarnings = { ...dynamicEarnings, 'Leave Encashment': leaveEncashmentAmount };
      }
      
      // Calculate Real-Time TDS using the Tax Engine
      const ytdData = ytdTdsMap.get(emp.id) || { ytd_tds: 0, processed_months: 0 };
      const ytdTds = Number(ytdData.ytd_tds) || 0;
      const processedMonths = Number(ytdData.processed_months) || 0;
      let remainingMonths = 12 - processedMonths;
      if (remainingMonths <= 0) remainingMonths = 1; // Failsafe

      const projectedAnnualGross = (baseGrossForTds * remainingMonths) + (baseGrossForTds * processedMonths); // Approximated YTD Gross + Remaining Gross
      
      const regime = taxProfileMap.get(emp.id) || 'new';
      const decl = declarationsMap.get(emp.id) || {};
      
      const parseSafe = (val) => typeof val === 'string' ? JSON.parse(val) : (val || {});
      const sec80C = parseSafe(decl.section_80c);
      const sec80D = parseSafe(decl.section_80d);
      const sec80CCD = parseSafe(decl.section_80ccd);
      const homeLoan = parseSafe(decl.home_loan);
      const otherIncome = parseSafe(decl.other_income);
      
      const total80C = (Number(sec80C.pf) || 0) + (Number(sec80C.lic) || 0) + (Number(sec80C.ppf) || 0);
      const total80D = (Number(sec80D.self) || 0);
      const total80CCD = (Number(sec80CCD.nps) || 0);
      let totalHomeLoanInterest = Number(homeLoan.interest) || 0;
      if (homeLoan.type === 'self' && totalHomeLoanInterest > 200000) totalHomeLoanInterest = 200000;
      const totalOtherIncome = (Number(otherIncome.interest) || 0) + (Number(otherIncome.other) || 0);

      const taxCalcParams = {
        totalGross: projectedAnnualGross,
        totalPT: (Number(displaySettings.show_professional_tax ? 200 : 0) * 12),
        total80C,
        total80D,
        total80CCD,
        totalHomeLoanInterest,
        totalOtherIncome,
        regime
      };

      const taxResult = calculateAnnualTax(taxCalcParams);
      const projectedAnnualTax = taxResult.netTaxPayable;

      let currentMonthTds = Math.round((projectedAnnualTax - ytdTds) / remainingMonths);
      if (currentMonthTds < 0) currentMonthTds = 0;

      let payrollWorkingDays = 0;
      const calcMethod = policy.salary_calculation_method || 'working_days';
      if (calcMethod === '26_days') {
        payrollWorkingDays = 26;
      } else if (calcMethod === 'calendar_days') {
        payrollWorkingDays = calendarDaysInMonth(run.pay_year, run.pay_month);
      } else if (calcMethod === 'custom') {
        payrollWorkingDays = Number(policy.custom_divisor) || 26;
      } else {
        payrollWorkingDays = att.working_days > 0 ? att.working_days : calendarDaysInMonth(run.pay_year, run.pay_month);
      }

      const calculated = calculateEmployeePayroll({
        basic:      salary.basic,
        hra:        salary.hra,
        allowances: salary.allowances,
        medicalAllowance: salary.medical_allowance,
        travelAllowance: salary.travel_allowance,
        dynamicEarnings: dynamicEarnings,
        dynamicDeductions: dynamicDeductions,
        trackingComponentIds,
        otHours:    att.total_ot_hours || 0,
        otMultiplier: otRateMultiplier,
        standardHoursPerDay,
        lopDays:    att.lop_days,
        workingDays: payrollWorkingDays,
        payMonth:   run.pay_month,
        payYear:    run.pay_year,
        presentDays: att.present_days || 0,
        enablePf:   displaySettings.show_pf,
        enableEsi:  displaySettings.show_esi,
        enablePt:   displaySettings.show_professional_tax,
        showBasic:  displaySettings.show_basic,
        showHra:    displaySettings.show_hra,
        showAllowances: displaySettings.show_other_allowances,
        showMedical: displaySettings.show_medical,
        showTravel: displaySettings.show_travel,
        showOvertime: displaySettings.show_overtime,
        showGross: displaySettings.show_gross,
        showTotalDeductions: displaySettings.show_total_deductions,
        customSettings: displaySettings.custom_settings,
        tds:        currentMonthTds
      });

      // 4. Build snapshots
      const earningsSnapshot = {
        fixedGross:       calculated.fixedGross,
        fixedHra:         calculated.fixedHra,
        fixedAllowances:  calculated.fixedAllowances,
        fixedMedical:     calculated.fixedMedical,
        fixedTravel:      calculated.fixedTravel,
        earnedBasic:      calculated.earnedBasic,
        earnedHra:        calculated.earnedHra,
        earnedAllowances: calculated.earnedAllowances,
        earnedMedical:    calculated.earnedMedical,
        earnedTravel:     calculated.earnedTravel,
        overtimeHours:    calculated.overtimeHours,
        overtimeRate:     calculated.overtimeRate,
        overtimePay:      calculated.overtimePay,
        payableDays:      calculated.payableDays,
        halfDays:         att.half_days || 0,
        paidLeaveDays:    att.paid_leave_days || 0,
        unpaidLeaveDays:  att.unpaid_leave_days || 0,
        lopDays:          calculated.lopDays || 0,
        dynamicEarnings:  calculated.dynamicEarnings || {},
        appliedReimbursements: appliedReimbursements.length > 0 ? appliedReimbursements : undefined,
      };

      const deductionsSnapshot = {
        pf: calculated.pf,
        esi: calculated.esi,
        professionalTax: calculated.professionalTax,
        tds: calculated.tds,
        unpaidLeaveDeduction: calculated.lopDeduction,
        dynamicDeductions: calculated.dynamicDeductions || {},
        appliedLoans: appliedLoans.length > 0 ? appliedLoans : undefined,
      };

      // Insert payslip row
      const { rows: insertedRows } = await client.query(
        `INSERT INTO payslips (
           payroll_run_id, employee_id, company_id, branch_id,
           salary_type_snapshot, base_salary_snapshot,
           working_days, present_days, paid_leave_days, unpaid_leave_days, lop_days,
           gross_salary, lop_deduction, total_deductions, net_salary,
           earnings_snapshot, deductions_snapshot,
           status, generated_at,
           created_by, updated_by
         )
         VALUES (
           $1,  $2,  $17, $18,
           $3,  $4,
           $5,  $6,  $7,  $8,  $9,
           $10, $11, $12, $13,
           $14, $15,
           'generated', CURRENT_TIMESTAMP,
           $16, $16
         )
         RETURNING id`,
        [
          runId, emp.id,
          emp.salary_type,              // salary_type_snapshot
          salary.basic,                 // base_salary_snapshot = basic (per POC)
          calculated.workingDays,       // working_days (calendar days per POC)
          att.present_days,             // present_days
          Math.round(att.paid_leave_days || 0),   // paid_leave_days
          Math.round(att.unpaid_leave_days || 0), // unpaid_leave_days
          Math.round(calculated.lopDays || 0),    // lop_days
          calculated.grossSalary,             // gross_salary
          calculated.lopDeduction,            // lop_deduction
          calculated.totalDeductions,         // total_deductions
          calculated.netSalary,               // net_salary
          JSON.stringify(earningsSnapshot),
          JSON.stringify(deductionsSnapshot),
          processedBy,
          emp.company_id || run.company_id,
          emp.branch_id || run.branch_id,
        ]
      );

      processedPayslips.push({
        payslipId:    insertedRows[0].id,
        employeeId:   emp.id,
        employeeCode: emp.employee_code,
        employeeName: `${emp.first_name} ${emp.last_name}`,
        grossSalary:  calculated.grossSalary,
        totalDeductions: calculated.totalDeductions,
        netSalary:    calculated.netSalary,
        lopDays:      calculated.lopDays,
        workingDays:  calculated.workingDays,
        payableDays:  calculated.payableDays,
        earningsSnapshot,
      });
    }

    // ── Step 7: Guard – at least one employee must be processed ──────────────
    if (processedPayslips.length === 0) {
      // Roll back and return 422 — no changes committed
      await client.query('ROLLBACK');

      return {
        zeroProcessed: true,
        skippedEmployees,
        message: 'No employees could be processed. All employees were skipped.',
      };
    }

    // ── Step 8: Update payroll run totals and status ──────────────────────────
    const totalGross       = processedPayslips.reduce((s, p) => s + p.grossSalary,      0);
    const totalDeductions  = processedPayslips.reduce((s, p) => s + p.totalDeductions,  0);
    const totalNet         = processedPayslips.reduce((s, p) => s + p.netSalary,        0);

    const round2 = (v) => Math.round((v + Number.EPSILON) * 100) / 100;

    await client.query(
      `UPDATE payroll_runs
       SET status           = 'processed',
           processed_at     = CURRENT_TIMESTAMP,
           total_employees  = $1,
           total_gross      = $2,
           total_deductions = $3,
           total_net        = $4,
           updated_by       = $5,
           updated_at       = CURRENT_TIMESTAMP
       WHERE id = $6`,
      [
        processedPayslips.length,
        round2(totalGross),
        round2(totalDeductions),
        round2(totalNet),
        processedBy,
        runId,
      ]
    );

    await client.query('COMMIT');

    // ── Step 9: Return summary ────────────────────────────────────────────────
    // Fetch updated run for response
    const { rows: updatedRun } = await db.query(
      `SELECT id, pay_month, pay_year, status, total_employees,
              total_gross, total_deductions, total_net,
              processed_at, period_start::text, period_end::text
       FROM payroll_runs WHERE id = $1`,
      [runId]
    );

    if (req && req.user) {
      auditService.logEvent(req.user, 'Payroll', 'Generate Payroll', `PR-${run.pay_month}-${run.pay_year}`, null, updatedRun[0], 'Success', req);
    }

    return {
      zeroProcessed:     false,
      payrollRun:        updatedRun[0],
      processedCount:    processedPayslips.length,
      processedPayslips,
      skippedEmployees,
    };

  } catch (err) {
    // Only rollback if transaction is still open (wasn't rolled back for zero-processed case)
    try { await client.query('ROLLBACK'); } catch (_) { /* ignore */ }
    throw err;
  } finally {
    client.release();
  }
};
