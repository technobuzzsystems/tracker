const db = require('../../../config/database');

const loanTools = [
  {
    name: 'get_loan_count',
    description: 'Retrieves total active and past employee loans count.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { status: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT COUNT(*) as count FROM loans l JOIN employees e ON l.employee_id = e.id WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::varchar IS NULL OR l.status::varchar = $2)`,
        [companyId, params.status || null]
      );
      return { ok: true, data: { count: parseInt(rows[0].count, 10) } };
    }
  },
  {
    name: 'list_loans',
    description: 'Lists all employee loans.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { status: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT l.id, e.employee_code, e.first_name, e.last_name, lt.name as loan_type_name, l.principal_amount, l.emi_amount, l.remaining_balance, l.status
         FROM loans l JOIN employees e ON l.employee_id = e.id JOIN loan_types lt ON l.loan_type_id = lt.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::varchar IS NULL OR l.status::varchar = $2) LIMIT 20`,
        [companyId, params.status || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_employee_loan',
    description: 'Retrieves specific loan details for an employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { employee_name: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT l.*, e.employee_code, e.first_name, e.last_name, lt.name as loan_type_name
         FROM loans l JOIN employees e ON l.employee_id = e.id JOIN loan_types lt ON l.loan_type_id = lt.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%')) LIMIT 1`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_total_loan_balance',
    description: 'Calculates total outstanding loan balances company-wide.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT COALESCE(SUM(remaining_balance), 0) as total_balance FROM loans l JOIN employees e ON l.employee_id = e.id WHERE ($1::uuid IS NULL OR e.company_id = $1) AND l.status::varchar = 'active'`,
        [companyId]
      );
      return { ok: true, data: { total_balance: parseFloat(rows[0].total_balance) } };
    }
  },
  {
    name: 'get_loan_repayment_history',
    description: 'Retrieves EMI payment history for a loan.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { employee_name: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT lr.repayment_date, lr.amount, lr.principal_component, lr.interest_component, lr.repayment_type
         FROM loan_repayments lr JOIN loans l ON lr.loan_id = l.id JOIN employees e ON l.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%')) ORDER BY lr.repayment_date DESC LIMIT 20`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_employee_loan_summary',
    description: 'Summarizes active loan, EMI, and remaining balance for an employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { employee_name: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, COUNT(l.id) as active_loans, SUM(l.remaining_balance) as total_remaining
         FROM employees e LEFT JOIN loans l ON l.employee_id = e.id AND l.status::varchar = 'active'
         WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%'))
         GROUP BY e.id, e.employee_code, e.first_name, e.last_name LIMIT 1`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_loan_repayment_schedule',
    description: 'Retrieves repayment schedule for authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        `SELECT lr.repayment_date, lr.amount, lr.repayment_type FROM loan_repayments lr JOIN loans l ON lr.loan_id = l.id WHERE l.employee_id = $1 ORDER BY lr.repayment_date ASC`,
        [securityContext.employeeId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_my_loans',
    description: 'Retrieves active loans for authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        `SELECT l.*, lt.name as loan_type_name FROM loans l JOIN loan_types lt ON l.loan_type_id = lt.id WHERE l.employee_id = $1`,
        [securityContext.employeeId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_loan_repayment_trend',
    description: 'Retrieves monthly loan repayment collection and outstanding balance trends.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT
           COUNT(l.id)::int as total_loans,
           COALESCE(SUM(l.principal_amount), 0)::float as total_principal_disbursed,
           COALESCE(SUM(l.remaining_balance), 0)::float as total_outstanding_balance,
           COALESCE(SUM(l.total_repayment - l.remaining_balance), 0)::float as total_repaid_amount,
           COUNT(CASE WHEN l.status::varchar = 'active' THEN 1 END)::int as active_loans_count,
           COUNT(CASE WHEN l.status::varchar = 'closed' OR l.remaining_balance = 0 THEN 1 END)::int as closed_loans_count
         FROM loans l
         WHERE ($1::uuid IS NULL OR l.company_id = $1)`,
        [companyId]
      );
      return { ok: true, data: rows[0] || null };
    }
  }
];

module.exports = loanTools;
