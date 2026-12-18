const chatRepository = require('./chat.repository');

/**
 * In-Process AI Tool Gateway & Registry
 *
 * SECURITY RULES:
 * 1. LLM arguments NEVER override authorization or tenant scope (companyId, branchId, employeeId, userId, role, permissions are stripped/rejected).
 * 2. Role-Based Access Control (RBAC): Every tool checks tool.allowedRoles against securityContext.role.
 * 3. Null Employee Protection: Self-service tools immediately return EMPLOYEE_CONTEXT_REQUIRED if securityContext.employeeId is null.
 * 4. Audit Metadata: Every execution returns structured timing and status metadata for Phase 6 audit logging.
 */

// List of security/tenant fields that LLM is NEVER allowed to supply
const DISALLOWED_LLM_PARAMS = [
  'companyId', 'company_id',
  'branchId', 'branch_id',
  'employeeId', 'employee_id',
  'userId', 'user_id',
  'role', 'permissions'
];

/**
 * Tool Registry Definitions
 */
const TOOL_REGISTRY = {
  // 1. get_my_profile
  get_my_profile: {
    name: 'get_my_profile',
    description: 'Retrieves the authenticated user\'s own employee profile details (department, designation, manager, employment status).',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const data = await chatRepository.getMyProfile(securityContext.employeeId);
      if (!data) return { ok: false, error: 'NOT_FOUND', reason: 'Employee profile not found' };
      return { ok: true, data };
    }
  },

  // 2. get_my_payslip
  get_my_payslip: {
    name: 'get_my_payslip',
    description: 'Retrieves payslip breakdown (gross, deductions, net salary, attendance days) for the authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: {
      type: 'object',
      properties: {
        month: { type: 'integer', minimum: 1, maximum: 12, description: 'Month (1-12)' },
        year: { type: 'integer', minimum: 2000, maximum: 2099, description: 'Year (e.g. 2026)' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const data = await chatRepository.getMyPayslip(
        securityContext.employeeId,
        securityContext.companyId,
        params.month,
        params.year
      );
      return { ok: true, data };
    }
  },

  // 3. get_my_leave_balance
  get_my_leave_balance: {
    name: 'get_my_leave_balance',
    description: 'Retrieves current leave balance allocations, used days, and available days for the authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const data = await chatRepository.getMyLeaveBalance(
        securityContext.employeeId,
        securityContext.companyId
      );
      return { ok: true, data };
    }
  },

  // 4. get_my_attendance
  get_my_attendance: {
    name: 'get_my_attendance',
    description: 'Retrieves recent attendance punch records, work hours, and late marks for the authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: {
      type: 'object',
      properties: {
        month: { type: 'integer', minimum: 1, maximum: 12 },
        year: { type: 'integer', minimum: 2000, maximum: 2099 },
        limit: { type: 'integer', minimum: 1, maximum: 31 }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const data = await chatRepository.getMyAttendance(
        securityContext.employeeId,
        params.month,
        params.year,
        params.limit || 31
      );
      return { ok: true, data };
    }
  },

  // 5. get_my_loans
  get_my_loans: {
    name: 'get_my_loans',
    description: 'Retrieves active and historical loans, EMI amounts, and remaining balances for the authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const data = await chatRepository.getMyLoans(
        securityContext.employeeId,
        securityContext.companyId
      );
      return { ok: true, data };
    }
  },

  // 6. get_department_employee_count
  get_department_employee_count: {
    name: 'get_department_employee_count',
    description: 'Retrieves employee counts broken down by department within authorized company/branch scope.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      const data = await chatRepository.getDepartmentEmployeeCount(companyId, branchId);
      return { ok: true, data };
    }
  },

  // 7. get_pending_leave_requests
  get_pending_leave_requests: {
    name: 'get_pending_leave_requests',
    description: 'Retrieves pending leave requests requiring approval within authorized company/branch scope.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 50 }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      const data = await chatRepository.getPendingLeaveRequests(companyId, branchId, params.limit || 20);
      return { ok: true, data };
    }
  },

  // 8. get_branch_attendance_summary
  get_branch_attendance_summary: {
    name: 'get_branch_attendance_summary',
    description: 'Retrieves daily branch attendance summary (present, absent, leave, late counts) for a specific date.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$', description: 'Date in YYYY-MM-DD format' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      const data = await chatRepository.getBranchAttendanceSummary(companyId, branchId, params.date);
      return { ok: true, data };
    }
  },

  // 9. get_company_payroll_summary
  get_company_payroll_summary: {
    name: 'get_company_payroll_summary',
    description: 'Retrieves company-wide payroll processing summary (total gross, deductions, net payout, run status).',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'], // Branch Admin explicitly disallowed from whole-company payroll
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        month: { type: 'integer', minimum: 1, maximum: 12 },
        year: { type: 'integer', minimum: 2000, maximum: 2099 }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const data = await chatRepository.getCompanyPayrollSummary(companyId, params.month, params.year);
      return { ok: true, data };
    }
  },

  // 10. search_employees
  search_employees: {
    name: 'search_employees',
    description: 'Searches employees by name, code, or email within authorized company/branch scope.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', maxLength: 50, description: 'Search term (name, code, or email)' },
        department_id: { type: 'string', pattern: '^[0-9a-fA-F-]{36}$' },
        status: { type: 'string', enum: ['active', 'inactive', 'terminated'] },
        limit: { type: 'integer', minimum: 1, maximum: 50 }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      const data = await chatRepository.searchEmployees(
        companyId,
        branchId,
        params.query || null,
        params.department_id || null,
        params.status || null,
        params.limit || 20
      );
      return { ok: true, data };
    }
  },

  // 11. get_leave_history
  get_leave_history: {
    name: 'get_leave_history',
    description: 'Retrieves past leave requests, dates, total days, status, and approval details for the authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['pending', 'approved', 'rejected', 'cancelled'] },
        limit: { type: 'integer', minimum: 1, maximum: 50 }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const data = await chatRepository.getLeaveHistory(
        securityContext.employeeId,
        params.status || null,
        params.limit || 20
      );
      return { ok: true, data };
    }
  },

  // 12. get_holiday_calendar
  get_holiday_calendar: {
    name: 'get_holiday_calendar',
    description: 'Retrieves official company and branch holiday list for a given calendar year.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        year: { type: 'integer', minimum: 2000, maximum: 2099 }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const data = await chatRepository.getHolidayCalendar(companyId, params.year || null);
      return { ok: true, data };
    }
  },

  // 13. get_loan_repayment_schedule
  get_loan_repayment_schedule: {
    name: 'get_loan_repayment_schedule',
    description: 'Retrieves detailed EMI repayment schedule and payment history for an active loan belonging to the authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: {
      type: 'object',
      properties: {
        loan_id: { type: 'string', pattern: '^[0-9a-fA-F-]{36}$' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const data = await chatRepository.getLoanRepaymentSchedule(
        securityContext.employeeId,
        params.loan_id || null
      );
      if (!data) return { ok: false, error: 'NOT_FOUND', reason: 'No active loan or repayment schedule found' };
      return { ok: true, data };
    }
  },

  // 14. get_my_expenses
  get_my_expenses: {
    name: 'get_my_expenses',
    description: 'Retrieves submitted expense reimbursement claims, dates, categories, amounts, and approval statuses for the authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: {
      type: 'object',
      properties: {
        status: { type: 'string', enum: ['draft', 'submitted', 'pending', 'approved', 'rejected', 'paid'] },
        limit: { type: 'integer', minimum: 1, maximum: 50 }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const data = await chatRepository.getMyExpenses(
        securityContext.employeeId,
        securityContext.companyId,
        params.status || null,
        params.limit || 20
      );
      return { ok: true, data };
    }
  },

  // 15. get_my_performance_reviews
  get_my_performance_reviews: {
    name: 'get_my_performance_reviews',
    description: 'Retrieves performance review summaries, rating scores, achievements, and goals for the authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const data = await chatRepository.getMyPerformanceReviews(securityContext.employeeId);
      return { ok: true, data };
    }
  }
};

/**
 * Validates raw parameters against tool input schema and checks for forbidden authorization fields.
 */
function validateToolInput(tool, rawParams) {
  if (!rawParams || typeof rawParams !== 'object') {
    return { valid: true, cleanParams: {} };
  }

  const cleanParams = {};
  for (const [key, val] of Object.entries(rawParams)) {
    // 1. Reject forbidden security/tenant params supplied by LLM
    if (DISALLOWED_LLM_PARAMS.includes(key)) {
      return { valid: false, error: `Disallowed security parameter supplied: ${key}` };
    }

    // 2. Validate parameter against schema properties if schema defined
    const schemaProps = tool.inputSchema?.properties || {};
    if (!schemaProps[key]) {
      return { valid: false, error: `Unknown parameter for tool ${tool.name}: ${key}` };
    }

    const propSpec = schemaProps[key];
    if (propSpec.type === 'integer') {
      const num = Number(val);
      if (!Number.isInteger(num)) return { valid: false, error: `Parameter ${key} must be an integer` };
      if (propSpec.minimum !== undefined && num < propSpec.minimum) return { valid: false, error: `Parameter ${key} below minimum ${propSpec.minimum}` };
      if (propSpec.maximum !== undefined && num > propSpec.maximum) return { valid: false, error: `Parameter ${key} exceeds maximum ${propSpec.maximum}` };
      cleanParams[key] = num;
    } else if (propSpec.type === 'string') {
      const str = String(val).trim();
      if (propSpec.maxLength !== undefined && str.length > propSpec.maxLength) return { valid: false, error: `Parameter ${key} exceeds maxLength ${propSpec.maxLength}` };
      if (propSpec.pattern) {
        const regex = new RegExp(propSpec.pattern);
        if (!regex.test(str)) return { valid: false, error: `Parameter ${key} does not match required format pattern` };
      }
      if (propSpec.enum && !propSpec.enum.includes(str)) {
        return { valid: false, error: `Parameter ${key} must be one of: ${propSpec.enum.join(', ')}` };
      }
      cleanParams[key] = str;
    } else {
      cleanParams[key] = val;
    }
  }

  return { valid: true, cleanParams };
}

/**
 * Executes a tool securely using the In-Process AI Tool Gateway.
 *
 * @param {string} toolName Name of the tool to execute
 * @param {Object} rawParams User/LLM supplied arguments
 * @param {Object} securityContext Backend-authoritative frozen SecurityContext
 * @returns {Promise<Object>} Result object with ok, data, error, and audit metadata
 */
async function executeTool(toolName, rawParams, securityContext) {
  const startTime = Date.now();
  const tool = TOOL_REGISTRY[toolName];

  // Helper to build structured audit metadata
  const buildResult = (ok, data, errorCode, denialReason) => {
    const executionTimeMs = Date.now() - startTime;
    return {
      ok,
      data: data || null,
      error: errorCode || null,
      metadata: {
        toolName,
        executionStatus: ok ? 'SUCCESS' : (errorCode === 'FORBIDDEN' ? 'DENIED' : 'FAILED'),
        denialReason: denialReason || null,
        executionTimeMs
      }
    };
  };

  if (!tool) {
    return buildResult(false, null, 'NOT_FOUND', `Tool ${toolName} does not exist in registry`);
  }

  // 1. Role Authorization Check
  const role = securityContext?.role;
  const isSuperAdmin = role === 'SUPER_ADMIN' || role === 'SUPERADMIN';
  if (!isSuperAdmin && !tool.allowedRoles.includes(role)) {
    return buildResult(false, null, 'FORBIDDEN', `Role ${role} is not authorized to execute tool ${toolName}`);
  }

  // 2. Null Employee Protection Check for Self-Service Tools
  if (tool.isSelfService && !securityContext?.employeeId) {
    return buildResult(false, null, 'EMPLOYEE_CONTEXT_REQUIRED', 'No employee record linked to this authenticated user account');
  }

  // 3. Input Validation Check
  const validation = validateToolInput(tool, rawParams);
  if (!validation.valid) {
    return buildResult(false, null, 'INVALID_INPUT', validation.error);
  }

  // 4. Tool Execution
  try {
    const res = await tool.execute(validation.cleanParams, securityContext);
    if (!res.ok) {
      return buildResult(false, null, res.error || 'FAILED', res.reason || 'Tool execution returned error status');
    }
    return buildResult(true, res.data, null, null);
  } catch (err) {
    return buildResult(false, null, 'FAILED', err.message || 'Unhandled error during tool execution');
  }
}

/**
 * Returns JSON-schema compliant definitions of available tools for a given role (or all tools).
 */
function getToolSchemas(userRole) {
  const isSuperAdmin = userRole === 'SUPER_ADMIN' || userRole === 'SUPERADMIN';
  const schemas = [];

  for (const tool of Object.values(TOOL_REGISTRY)) {
    if (isSuperAdmin || !userRole || tool.allowedRoles.includes(userRole)) {
      schemas.push({
        name: tool.name,
        description: tool.description,
        parameters: tool.inputSchema
      });
    }
  }

  return schemas;
}

module.exports = {
  executeTool,
  getToolSchemas,
  TOOL_REGISTRY
};
