const db = require('../../../config/database');

const departmentTools = [
  {
    name: 'get_department_count',
    description: 'Retrieves total department count in company.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query('SELECT COUNT(*) as count FROM departments WHERE deleted_at IS NULL AND ($1::uuid IS NULL OR company_id = $1)', [companyId]);
      return { ok: true, data: { count: parseInt(rows[0].count, 10) } };
    }
  },
  {
    name: 'list_departments',
    description: 'Lists all active departments.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query('SELECT id, name, department_code FROM departments WHERE deleted_at IS NULL AND ($1::uuid IS NULL OR company_id = $1) ORDER BY name ASC', [companyId]);
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_department_employee_count',
    description: 'Retrieves active employee headcount per department.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { department_name: { type: 'string' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      const { rows } = await db.query(
        `SELECT d.name as department_name, COUNT(e.id) as active_employee_count
         FROM departments d
         LEFT JOIN employees e ON e.department_id = d.id AND e.deleted_at IS NULL AND e.status = 'active'
         WHERE d.deleted_at IS NULL AND ($1::uuid IS NULL OR d.company_id = $1)
           AND ($2::uuid IS NULL OR e.branch_id = $2)
           AND ($3::varchar IS NULL OR LOWER(d.name) LIKE LOWER('%' || $3 || '%'))
         GROUP BY d.id, d.name
         ORDER BY d.name ASC`,
        [companyId, branchId, params.department_name || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_department_detail',
    description: 'Retrieves detailed info for a specific department.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { department_name: { type: 'string' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT d.*, COUNT(e.id) as employee_count
         FROM departments d
         LEFT JOIN employees e ON e.department_id = d.id AND e.deleted_at IS NULL
         WHERE d.deleted_at IS NULL AND ($1::uuid IS NULL OR d.company_id = $1)
           AND LOWER(d.name) LIKE LOWER('%' || $2 || '%')
         GROUP BY d.id LIMIT 1`,
        [companyId, params.department_name || '']
      );
      if (rows.length === 0) return { ok: false, error: 'NOT_FOUND', reason: 'Department not found' };
      return { ok: true, data: rows[0] };
    }
  },
  {
    name: 'get_department_employee_ranking',
    description: 'Ranks departments by total employee headcount.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT d.name as department_name, COUNT(e.id) as total_employees
         FROM departments d
         JOIN employees e ON e.department_id = d.id AND e.deleted_at IS NULL
         WHERE d.deleted_at IS NULL AND ($1::uuid IS NULL OR d.company_id = $1)
         GROUP BY d.id, d.name ORDER BY total_employees DESC LIMIT 10`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  }
];

module.exports = departmentTools;
