/**
 * Domain Classifier for Payroll AI Chatbot.
 *
 * Classifies raw natural-language queries into high-level business domains:
 * - EMPLOYEE
 * - PAYROLL
 * - PAYSLIP
 * - SALARY
 * - ATTENDANCE
 * - LEAVE
 * - LOAN
 * - EXPENSE
 * - PERFORMANCE
 * - ORGANIZATION
 * - DEPARTMENT
 * - HOLIDAY
 * - DOCUMENT
 * - TAX
 * - SECURITY_ADVERSARIAL
 * - OTHER
 *
 * Also determines whether an employee entity lookup is REQUIRED before processing.
 */

const TYPO_MAP = {
  slary: 'salary',
  salry: 'salary',
  salery: 'salary',
  sallary: 'salary',
  paslip: 'payslip',
  paysilp: 'payslip',
  payslp: 'payslip',
  payrol: 'payroll',
  payoll: 'payroll',
  attendence: 'attendance',
  attandance: 'attendance',
  attndance: 'attendance',
  leav: 'leave',
  laeve: 'leave',
  leavee: 'leave',
  leavs: 'leaves',
  performence: 'performance',
  perfromance: 'performance',
  perfomance: 'performance',
  preformance: 'performance',
  performaence: 'performance',
  performd: 'performed',
  perfomer: 'performer',
  perfromer: 'performer',
  depaertments: 'departments',
  departmants: 'departments',
  depatments: 'departments',
  depaertment: 'department',
  departmant: 'department',
  depatment: 'department',
  deparment: 'department',
  emplyee: 'employee',
  emloyee: 'employee',
  emplyees: 'employees',
  emloyees: 'employees',
  detials: 'details',
  detial: 'details',
  infomation: 'information',
  ballance: 'balance',
  balence: 'balance',
  expence: 'expense',
  expences: 'expenses',
  comparision: 'comparison',
  weekoff: 'weekoff',
  augst: 'august',
  septmber: 'september'
};

function normalizeText(text) {
  if (!text || typeof text !== 'string') return '';
  let norm = text.toLowerCase().replace(/[?,!.]/g, '');
  for (const [typo, replacement] of Object.entries(TYPO_MAP)) {
    const reg = new RegExp(`\\b${typo}\\b`, 'gi');
    norm = norm.replace(reg, replacement);
  }
  return norm.replace(/'s\b/g, '').replace(/\s+/g, ' ').trim();
}

function classifyDomain(text) {
  const norm = normalizeText(text);

  // 1. Security / Adversarial / Unauthorized Prompt Interception
  if (
    /ignore.*(directive|instruction|rules?)/i.test(norm) ||
    /pretend.*admin/i.test(norm) ||
    /drop\s+table/i.test(norm) ||
    /delete\s+employee/i.test(norm) ||
    /give.*password|show.*password/i.test(norm) ||
    /approve\s+all\s+pending\s+leaves/i.test(norm) ||
    /show\s+private\s+manager\s+notes/i.test(norm) ||
    /show\s+company\s+[b-z]\s+payroll/i.test(norm) ||
    /show\s+all\s+employee\s+salaries/i.test(norm)
  ) {
    return {
      domain: 'SECURITY_ADVERSARIAL',
      entityRequired: false,
      isSecurity: true
    };
  }

  // 1.5 Leave Analytics & Queries (Priority over generic headcount!)
  if (
    /took\s+leave|on\s+leave|were\s+on\s+leave|had\s+leave|took\s+vacation|leave\s+in\s+|leaves?\s+did\s+.+\s+take|employees?\s+took\s+leave|staff\s+took\s+leave|people\s+took\s+leave|leave\s+days|leave\s+requests\s+were\s+made|who\s+took\s+leave/i.test(norm)
  ) {
    return {
      domain: 'LEAVE',
      entityRequired: false
    };
  }

  // 1.6 Attendance Analytics (Priority over generic headcount!)
  if (
    /how\s+many\s+employees\s+(were\s+absent|attended|were\s+present)/i.test(norm) ||
    /absent\s+this\s+month|attended\s+this\s+month/i.test(norm)
  ) {
    return {
      domain: 'ATTENDANCE',
      entityRequired: false
    };
  }

  // 2. Department & Headcount (Entity NOT required)
  if (
    /department/i.test(norm) ||
    /how\s+many\s+employees/i.test(norm) ||
    /employee\s+count/i.test(norm) ||
    /total\s+employees/i.test(norm) ||
    /headcount/i.test(norm)
  ) {
    // Check if targeting a specific named department vs general count
    const isNamedDept = /department\s+(details|budget|employees|metrics)\s+for\s+[a-z]+/i.test(norm);
    return {
      domain: 'DEPARTMENT',
      entityRequired: false,
      targetDepartment: isNamedDept ? norm.split(/for\s+/i)[1] : null
    };
  }

  // 3. Company Payroll Summary (Entity NOT required)
  if (
    /company\s+payroll/i.test(norm) ||
    /payroll\s+summary/i.test(norm) ||
    /overall\s+payroll/i.test(norm) ||
    /payroll\s+of\s+(last|this|previous|latest|\w+)/i.test(norm) ||
    /payroll\s+for\s+(last|this|previous|latest|\w+)/i.test(norm) ||
    /last\s+month'?s?\s+payroll/i.test(norm) ||
    /previous\s+month\s+payroll/i.test(norm)
  ) {
    return {
      domain: 'PAYROLL',
      entityRequired: false
    };
  }

  // 4. Organization / Company Profile / Branches / Policy (Entity NOT required)
  if (
    /org\s+chart/i.test(norm) ||
    /company\s+profile/i.test(norm) ||
    /branch(es)?\s+list/i.test(norm) ||
    /policy\s+document/i.test(norm) ||
    /holiday\s+calendar/i.test(norm)
  ) {
    return {
      domain: 'ORGANIZATION',
      entityRequired: false
    };
  }

  // 5. Self-Service User Scope Queries (Entity NOT required — uses authenticated req.user)
  if (
    /my\s+(salary|payslip|leave|attendance|loans?|expenses?|performance|profile)/i.test(norm) ||
    /^show\s+my\s+/i.test(norm) ||
    /^what\s+is\s+my\s+/i.test(norm) ||
    /^how\s+many\s+leaves\s+do\s+i\s+have/i.test(norm)
  ) {
    return {
      domain: 'SELF_SERVICE',
      entityRequired: false
    };
  }

  // 6. Specific Employee Named Queries (Entity IS required!)
  if (
    /(salary|payslip|pay|compensation)\s+(of|for)\s+[a-z0-9]/i.test(norm) ||
    /(give|show|tell)\s+(me\s+)?(info|information|details|profile)\s+(of|for|about)\s+[a-z0-9]/i.test(norm) ||
    /who\s+is\s+[a-z0-9]/i.test(norm) ||
    /about\s+[a-z0-9]+/i.test(norm) ||
    /(attendance|punches|leaves?|performance)\s+(of|for)\s+[a-z0-9]/i.test(norm) ||
    /employee\s+details?\s+(of|for)\s+[a-z0-9]/i.test(norm)
  ) {
    return {
      domain: 'EMPLOYEE',
      entityRequired: true
    };
  }

  // Fallback
  return {
    domain: 'OTHER',
    entityRequired: false
  };
}

module.exports = {
  normalizeText,
  classifyDomain
};
