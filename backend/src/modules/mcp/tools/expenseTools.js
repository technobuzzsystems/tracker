const db = require('../../../config/database');

const expenseTools = [
  {
    name: 'get_expense_count',
    description: 'Retrieves expense reimbursement claim count.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { status: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT COUNT(*) as count FROM expense_claims ec JOIN employees e ON ec.employee_id = e.id WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::varchar IS NULL OR ec.status = $2)`,
        [companyId, params.status || null]
      );
      return { ok: true, data: { count: parseInt(rows[0].count, 10) } };
    }
  },
  {
    name: 'get_expense_sum',
    description: 'Calculates total financial amount of expense claims.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { status: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT COALESCE(SUM(amount_claimed), 0) as total_amount FROM expense_claims ec JOIN employees e ON ec.employee_id = e.id WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::varchar IS NULL OR ec.status = $2)`,
        [companyId, params.status || null]
      );
      return { ok: true, data: { total_amount: parseFloat(rows[0].total_amount) } };
    }
  },
  {
    name: 'get_expense_stats',
    description: 'Calculates average/max/min expense claim statistics.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT AVG(amount_claimed) as avg_claim, MAX(amount_claimed) as max_claim, MIN(amount_claimed) as min_claim FROM expense_claims ec JOIN employees e ON ec.employee_id = e.id WHERE ($1::uuid IS NULL OR e.company_id = $1)`,
        [companyId]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_employee_expense_summary',
    description: 'Retrieves total expense claims for an employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { employee_name: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, COUNT(ec.id) as total_claims, SUM(ec.amount_claimed) as total_claimed
         FROM employees e LEFT JOIN expense_claims ec ON ec.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%'))
         GROUP BY e.id, e.employee_code, e.first_name, e.last_name LIMIT 1`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_pending_expense_claims',
    description: 'Lists pending expense claims requiring approval.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT ec.id, e.employee_code, e.first_name, e.last_name, ec.expense_date, ec.amount_claimed, ec.status
         FROM expense_claims ec JOIN employees e ON ec.employee_id = e.id WHERE ec.status = 'pending' AND ($1::uuid IS NULL OR e.company_id = $1) LIMIT 20`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_expense_by_category',
    description: 'Breakdown of expense claims by category.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT cat.name as category_name, COUNT(ec.id) as claim_count, SUM(ec.amount_claimed) as total_amount
         FROM expense_categories cat LEFT JOIN expense_claims ec ON ec.category_id = cat.id
         WHERE ($1::uuid IS NULL OR cat.company_id = $1) GROUP BY cat.id, cat.name ORDER BY total_amount DESC`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_my_expenses',
    description: 'Retrieves expense claims for authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        'SELECT ec.expense_date, ec.amount_claimed, ec.status, cat.name as category_name FROM expense_claims ec LEFT JOIN expense_categories cat ON ec.category_id = cat.id WHERE ec.employee_id = $1 ORDER BY ec.expense_date DESC LIMIT 20',
        [securityContext.employeeId]
      );
      return { ok: true, data: rows };
    }
  }
];

module.exports = expenseTools;
