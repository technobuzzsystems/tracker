const db = require('../../../config/database');

const leaveTools = [
  {
    name: 'get_leave_employee_count',
    description: 'Retrieves count of distinct employees on leave during a month.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || (new Date().getMonth() + 1);
      const year = params.year || new Date().getFullYear();
      const { rows } = await db.query(
        `SELECT COUNT(DISTINCT lr.employee_id) as count
         FROM leave_requests lr
         JOIN employees e ON lr.employee_id = e.id
         WHERE lr.status = 'approved' AND ($1::uuid IS NULL OR e.company_id = $1)
           AND EXTRACT(MONTH FROM lr.from_date) = $2 AND EXTRACT(YEAR FROM lr.from_date) = $3`,
        [companyId, month, year]
      );
      return { ok: true, data: { count: parseInt(rows[0].count, 10) } };
    }
  },
  {
    name: 'get_leave_request_count',
    description: 'Retrieves total leave requests submitted in a month/year.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || (new Date().getMonth() + 1);
      const year = params.year || new Date().getFullYear();
      const { rows } = await db.query(
        `SELECT COUNT(*) as count FROM leave_requests lr
         JOIN employees e ON lr.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1)
           AND EXTRACT(MONTH FROM lr.from_date) = $2 AND EXTRACT(YEAR FROM lr.from_date) = $3`,
        [companyId, month, year]
      );
      return { ok: true, data: { total_requests: parseInt(rows[0].count, 10) } };
    }
  },
  {
    name: 'get_leave_days',
    description: 'Calculates total approved leave days taken in a month/year.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || (new Date().getMonth() + 1);
      const year = params.year || new Date().getFullYear();
      const { rows } = await db.query(
        `SELECT COALESCE(SUM(lr.total_days), 0) as total_leave_days
         FROM leave_requests lr
         JOIN employees e ON lr.employee_id = e.id
         WHERE lr.status = 'approved' AND ($1::uuid IS NULL OR e.company_id = $1)
           AND EXTRACT(MONTH FROM lr.from_date) = $2 AND EXTRACT(YEAR FROM lr.from_date) = $3`,
        [companyId, month, year]
      );
      return { ok: true, data: { total_days: parseFloat(rows[0].total_leave_days) } };
    }
  },
  {
    name: 'get_employee_leave',
    description: 'Retrieves leave history for a specified employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        employee_name: { type: 'string' },
        status: { type: 'string' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const empIdFilter = securityContext.role === 'EMPLOYEE' ? securityContext.employeeId : null;
      const { rows } = await db.query(
        `SELECT lr.id, lr.from_date, lr.to_date, lr.total_days, lr.status, lr.reason, lt.leave_name
         FROM leave_requests lr
         JOIN employees e ON lr.employee_id = e.id
         JOIN leave_types lt ON lr.leave_type_id = lt.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::uuid IS NULL OR e.id = $2)
           AND ($3::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $3 || '%') OR LOWER(e.employee_code) = LOWER($3))
           AND ($4::varchar IS NULL OR lr.status::varchar = $4)
         ORDER BY lr.from_date DESC LIMIT 20`,
        [companyId, empIdFilter, params.employee_name || null, params.status || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'list_leave_types',
    description: 'Lists all defined leave types and policies in company.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        'SELECT id, leave_name, leave_code, max_days, is_paid FROM leave_types ORDER BY leave_name ASC'
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_most_leave_employee',
    description: 'Finds employee(s) who took the highest leave days.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || (new Date().getMonth() + 1);
      const year = params.year || new Date().getFullYear();
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, SUM(lr.total_days) as total_days_taken
         FROM leave_requests lr
         JOIN employees e ON lr.employee_id = e.id
         WHERE lr.status = 'approved' AND ($1::uuid IS NULL OR e.company_id = $1)
           AND EXTRACT(MONTH FROM lr.from_date) = $2 AND EXTRACT(YEAR FROM lr.from_date) = $3
         GROUP BY e.id, e.employee_code, e.first_name, e.last_name
         ORDER BY total_days_taken DESC LIMIT 5`,
        [companyId, month, year]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_employees_who_took_leave',
    description: 'Lists all employees who took leave during a month/year.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || (new Date().getMonth() + 1);
      const year = params.year || new Date().getFullYear();
      const { rows } = await db.query(
        `SELECT DISTINCT e.employee_code, e.first_name, e.last_name, d.name as department_name
         FROM leave_requests lr
         JOIN employees e ON lr.employee_id = e.id
         LEFT JOIN departments d ON e.department_id = d.id
         WHERE lr.status = 'approved' AND ($1::uuid IS NULL OR e.company_id = $1)
           AND EXTRACT(MONTH FROM lr.from_date) = $2 AND EXTRACT(YEAR FROM lr.from_date) = $3
         ORDER BY e.first_name ASC`,
        [companyId, month, year]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_employee_specific_leave',
    description: 'Retrieves leave history for a specific employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { employee_name: { type: 'string' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT lr.from_date, lr.to_date, lr.total_days, lr.status, lt.leave_name
         FROM leave_requests lr
         JOIN employees e ON lr.employee_id = e.id
         JOIN leave_types lt ON lr.leave_type_id = lt.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%'))
         ORDER BY lr.from_date DESC LIMIT 10`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_pending_leave_approvals',
    description: 'Lists pending leave requests requiring manager/HR approval.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { limit: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      const { rows } = await db.query(
        `SELECT lr.id, e.first_name, e.last_name, e.employee_code, lt.leave_name, lr.from_date, lr.to_date, lr.total_days, lr.reason
         FROM leave_requests lr
         JOIN employees e ON lr.employee_id = e.id
         JOIN leave_types lt ON lr.leave_type_id = lt.id
         WHERE lr.status = 'pending' AND ($1::uuid IS NULL OR e.company_id = $1) AND ($2::uuid IS NULL OR e.branch_id = $2)
         ORDER BY lr.created_at DESC LIMIT $3`,
        [companyId, branchId, params.limit || 20]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_leave_approval_history',
    description: 'Retrieves audit trail of past leave approval/rejection decisions.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { employee_name: { type: 'string' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT lah.id, e.first_name, e.last_name, lah.action, lah.remarks, lah.action_at
         FROM leave_approval_history lah
         JOIN leave_requests lr ON lah.leave_id = lr.id
         JOIN employees e ON lr.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%'))
         ORDER BY lah.action_at DESC LIMIT 20`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_leave_utilization',
    description: 'Calculates leave utilization percentages across departments.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT d.name as department_name, COUNT(lr.id) as leave_requests_count, COALESCE(SUM(lr.total_days), 0) as total_leave_days
         FROM departments d
         LEFT JOIN employees e ON e.department_id = d.id
         LEFT JOIN leave_requests lr ON lr.employee_id = e.id AND lr.status = 'approved'
         WHERE ($1::uuid IS NULL OR d.company_id = $1)
         GROUP BY d.id, d.name ORDER BY total_leave_days DESC`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_department_leave_breakdown',
    description: 'Retrieves aggregated leave utilization and total leave days taken broken down by department.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT
           d.name as department_name,
           COUNT(lr.id)::int as leave_requests_count,
           COALESCE(SUM(lr.total_days), 0)::float as total_leave_days,
           COUNT(DISTINCT lr.employee_id)::int as employees_on_leave
         FROM departments d
         JOIN employees e ON e.department_id = d.id
         JOIN leave_requests lr ON lr.employee_id = e.id
         WHERE lr.status = 'approved'
           AND ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::integer IS NULL OR EXTRACT(MONTH FROM lr.from_date) = $2)
           AND ($3::integer IS NULL OR EXTRACT(YEAR FROM lr.from_date) = $3)
         GROUP BY d.id, d.name
         ORDER BY total_leave_days DESC`,
        [companyId, params.month || null, params.year || null]
      );
      return { ok: true, data: rows };
    }
  }
];

module.exports = leaveTools;
