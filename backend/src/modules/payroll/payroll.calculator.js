/**
 * payroll.calculator.js
 *
 * Pure calculation functions for the POC Payroll Processing Engine.
 * No database access. All monetary arithmetic uses decimal-safe rounding.
 *
 * POC Rules (documented):
 * ─────────────────────────────────────────────────────────────────────────────
 * Working Days : Total calendar days in the pay month.
 * LOP Days     : COUNT of attendance records with status = 'absent' for the
 *                employee within the pay period (deleted_at IS NULL).
 *                Half-day absent counts as 0.5 LOP days.
 *                attendance status 'on_leave' is NOT counted here because:
 *                (a) leave_requests / leave_types tables are not applied in the
 *                    current DB, so paid/unpaid classification is unavailable.
 *                (b) To prevent double-counting, 'on_leave' attendance rows are
 *                    treated as present (paid leave assumed by default).
 * Payable Days : Working Days - LOP Days.
 *
 * Earnings (pro-rata):
 *   earnedBasic      = ROUND(basic      / workingDays × payableDays, 2)
 *   earnedHra        = ROUND(hra        / workingDays × payableDays, 2)
 *   earnedAllowances = ROUND(allowances / workingDays × payableDays, 2)
 *   grossSalary      = earnedBasic + earnedHra + earnedAllowances
 *
 * Deductions:
 *   PF               = MIN(ROUND(earnedBasic × 0.12, 2), 1800.00)
 *                      Cap: ₹1,800/month (12% of ₹15,000 ceiling)
 *   ESI              = grossSalary <= 21000 ? ROUND(grossSalary × 0.0075, 2) : 0
 *   Professional Tax = February → ₹300, all other months → ₹200
 *                      (only when applicable — for POC applied universally)
 *   totalDeductions  = PF + ESI + professionalTax
 *   netSalary        = grossSalary - totalDeductions
 *
 * LOP Treatment:
 *   Earnings are already prorated (grossSalary reduced via payableDays).
 *   lop_deduction stored in payslips = fixedGross - grossSalary (informational).
 *   LOP is NOT subtracted again from netSalary.
 * ─────────────────────────────────────────────────────────────────────────────
 */

const PF_RATE          = 0.12;
const PF_CAP           = 1800.00;   // Max PF per month
const ESI_RATE         = 0.0075;
const ESI_THRESHOLD    = 21000.00;  // ESI applies only if gross <= this
const PT_STANDARD      = 200.00;
const PT_FEBRUARY      = 300.00;

/**
 * Round a number to 2 decimal places (monetary rounding).
 * @param {number} value
 * @returns {number}
 */
const round2 = (value) => Math.round((value + Number.EPSILON) * 100) / 100;

/**
 * Calculate the number of calendar days in a given month/year.
 * @param {number} year
 * @param {number} month  1-12
 * @returns {number}
 */
const calendarDaysInMonth = (year, month) => new Date(year, month, 0).getDate();

/**
 * Calculate payroll for a single employee.
 *
 * @param {Object} params
 * @param {number} params.basic           - Monthly basic salary
 * @param {number} params.hra             - Monthly HRA
 * @param {number} params.allowances      - Monthly allowances
 * @param {number} params.lopDays         - Loss-of-pay days (from attendance)
 * @param {number} params.workingDays     - Total calendar days in pay month
 * @param {number} params.payMonth        - 1-12
 * @param {number} params.payYear
 * @returns {Object} Calculation result
 */
const calculateEmployeePayroll = ({ 
  basic, hra, allowances, medicalAllowance, travelAllowance, 
  dynamicEarnings = {}, dynamicDeductions = {}, trackingComponentIds = [], 
  otHours, otMultiplier, standardHoursPerDay, lopDays, workingDays, 
  payMonth, payYear, presentDays, enablePf, enableEsi, enablePt, tds = 0,
  showBasic, showHra, showAllowances, showMedical, showTravel, 
  showOvertime, showGross, showTotalDeductions, customSettings = {}
}) => {
  const rawB = Number(basic);
  const rawH = Number(hra);
  const rawA = Number(allowances);
  const rawM = Number(medicalAllowance) || 0;
  const rawT = Number(travelAllowance) || 0;
  
  const b = showBasic !== false ? rawB : 0;
  const h = showHra !== false ? rawH : 0;
  const a = showAllowances !== false ? rawA : 0;
  const m = showMedical !== false ? rawM : 0;
  const t = showTravel !== false ? rawT : 0;
  
  let dynamicEarningsSum = 0;
  const earnedDynamicEarnings = {};
  Object.entries(dynamicEarnings).forEach(([key, val]) => {
    if (!trackingComponentIds.includes(key)) {
      if (customSettings[key] !== false) {
        const numVal = Number(val) || 0;
        dynamicEarningsSum += numVal;
        earnedDynamicEarnings[key] = numVal;
      }
    }
  });

  const fixedGross = round2(b + h + a + m + t + dynamicEarningsSum);
  const lop        = Math.min(Number(lopDays), workingDays); 
  const payable    = workingDays - lop;
  const payableRatio = workingDays > 0 ? (payable / workingDays) : 0;

  const earnedBasic      = b;
  const earnedHra        = h;
  const earnedAllowances = a;
  const earnedMedical    = m;
  const earnedTravel     = t;

  // LOP deduction calculated on fixedGross
  const perDaySalary = workingDays > 0 ? (fixedGross / workingDays) : 0;
  const lopDeduction = round2(perDaySalary * lop);

  // Overtime Calculation
  const hourlyRate = workingDays > 0 && standardHoursPerDay > 0 ? perDaySalary / standardHoursPerDay : 0;
  const overtimeRate = round2(hourlyRate * Number(otMultiplier || 1));
  let overtimePay = round2(overtimeRate * Number(otHours || 0));
  if (showOvertime === false) overtimePay = 0;

  let grossSalary = round2(fixedGross + overtimePay);
  if (showGross === false) grossSalary = 0;

  // PF calculated strictly on the true prorated basic (rawB), independently of the Basic toggle
  const pfBasicBase = round2(rawB * payableRatio);
  const pf = (enablePf !== false) ? round2(Math.min(pfBasicBase * PF_RATE, PF_CAP)) : 0;

  // ESI calculated on true prorated gross (using raw components)
  // ESIC applies ONLY if gross wages <= ₹21,000/month (ESI_THRESHOLD)
  const trueFixedGross = rawB + rawH + rawA + rawM + rawT + dynamicEarningsSum; // rough approx of true gross
  const esiGrossBase = round2(trueFixedGross * payableRatio + overtimePay);
  const esi = (enableEsi !== false && esiGrossBase <= ESI_THRESHOLD)
    ? round2(esiGrossBase * ESI_RATE)
    : 0;

  const pt = (enablePt !== false) ? (payMonth === 2 ? PT_FEBRUARY : PT_STANDARD) : 0;
  const appliedTds = Number(tds) || 0;

  let totalDeductions = round2(pf + esi + pt + lopDeduction + appliedTds);

  const finalDynamicDeductions = {};
  let dynamicDeductionsSum = 0;
  Object.entries(dynamicDeductions).forEach(([key, val]) => {
    if (!trackingComponentIds.includes(key)) {
      if (customSettings[key] !== false) {
        const deductVal = Number(val) || 0;
        finalDynamicDeductions[key] = deductVal;
        dynamicDeductionsSum += deductVal;
      }
    }
  });

  let allTotalDeductions = round2(totalDeductions + dynamicDeductionsSum);
  if (showTotalDeductions === false) allTotalDeductions = 0;

  const netSalary = round2(Math.max(0, grossSalary - allTotalDeductions));

  return {
    fixedGross,
    fixedHra: h,
    fixedAllowances: a,
    fixedMedical: m,
    fixedTravel: t,
    workingDays,
    lopDays: lop,
    payableDays: payable,
    earnedBasic,
    earnedHra,
    earnedAllowances,
    earnedMedical,
    earnedTravel,
    overtimeHours: Number(otHours || 0),
    overtimeRate,
    overtimePay,
    grossSalary,
    lopDeduction,
    pf,
    esi,
    professionalTax: pt,
    tds: appliedTds,
    totalDeductions: allTotalDeductions,
    netSalary,
    dynamicEarnings: earnedDynamicEarnings,
    dynamicDeductions: finalDynamicDeductions
  };
};

module.exports = { calculateEmployeePayroll, calendarDaysInMonth, round2 };
