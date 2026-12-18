const db = require('../../../config/database');

const orgTools = [
  {
    name: 'get_company_details',
    description: 'Retrieves company metadata (name, address, email).',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query('SELECT id, name, address, email, phone, status FROM companies WHERE ($1::uuid IS NULL OR id = $1) LIMIT 1', [companyId]);
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_branch_count',
    description: 'Retrieves count of operating company branches.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query('SELECT COUNT(*) as count FROM branches WHERE ($1::uuid IS NULL OR company_id = $1)', [companyId]);
      return { ok: true, data: { branch_count: parseInt(rows[0].count, 10) } };
    }
  },
  {
    name: 'list_branches',
    description: 'Lists all company branches.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query('SELECT id, branch_name, branch_code, state FROM branches WHERE ($1::uuid IS NULL OR company_id = $1) ORDER BY branch_name ASC', [companyId]);
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_employee_branch',
    description: 'Retrieves branch assignment for a specific employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { employee_name: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, b.branch_name, b.state
         FROM employees e LEFT JOIN branches b ON e.branch_id = b.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%')) LIMIT 1`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_company_branch_hierarchy',
    description: 'Retrieves branch hierarchy with city, state, and employee headcount.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT b.id, b.branch_name, b.branch_code, b.address, b.state, COUNT(e.id)::int as employee_count
         FROM branches b
         LEFT JOIN employees e ON e.branch_id = b.id
         WHERE ($1::uuid IS NULL OR b.company_id = $1) AND b.deleted_at IS NULL
         GROUP BY b.id, b.branch_name, b.branch_code, b.address, b.state
         ORDER BY b.branch_name ASC`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  }
];

module.exports = orgTools;
