const db = require('../../../config/database');
const chatRepository = require('../../chat/chat.repository');

/**
 * Admin & HR MCP Tool Definitions
 */
const adminTools = [
  {
    name: 'get_department_employee_count',
    description: 'Retrieves employee counts broken down by department within authorized company/branch scope.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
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
  {
    name: 'get_pending_leave_requests',
    description: 'Retrieves pending leave requests requiring approval within authorized company/branch scope.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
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
  {
    name: 'get_branch_attendance_summary',
    description: 'Retrieves daily branch attendance summary (present, absent, leave, late counts) for a specific date.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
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
  {
    name: 'get_company_payroll_summary',
    description: 'Retrieves company-wide payroll processing summary (total gross, deductions, net payout, run status).',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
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
  {
    name: 'search_employees',
    description: 'Searches employees by name, code, or email within authorized company/branch scope.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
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
  {
    name: 'get_holiday_calendar',
    description: 'Retrieves official company and branch holiday list for a given calendar year.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        year: { type: 'integer', minimum: 2000, maximum: 2099, description: 'Year (e.g. 2026)' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        'SELECT id, name, holiday_date, holiday_year FROM holidays WHERE ($1::integer IS NULL OR holiday_year = $1) ORDER BY holiday_date ASC',
        [params.year || null]
      );
      return { ok: true, data: rows };
    }
  }
];

module.exports = adminTools;
