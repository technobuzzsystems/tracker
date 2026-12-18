const db = require('../../../config/database');

const employeeTools = [
  {
    name: 'get_my_profile',
    description: "Retrieves the authenticated user's own employee profile details.",
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.status,
                d.name as department_name, des.title as designation_name, u.email
         FROM employees e
         LEFT JOIN users u ON e.user_id = u.id
         LEFT JOIN departments d ON e.department_id = d.id
         LEFT JOIN designations des ON e.designation_id = des.id
         WHERE e.id = $1 AND e.deleted_at IS NULL`,
        [securityContext.employeeId]
      );
      if (rows.length === 0) return { ok: false, error: 'NOT_FOUND', reason: 'Profile not found' };
      return { ok: true, data: rows[0] };
    }
  },
  {
    name: 'get_employee_count',
    description: 'Retrieves total employee count filtered by status, employment type, or department.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        active_only: { type: 'boolean' },
        status: { type: 'string' },
        department_name: { type: 'string' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      let q = `SELECT COUNT(*) as total_employees FROM employees e
               LEFT JOIN departments d ON e.department_id = d.id
               WHERE e.deleted_at IS NULL
                 AND ($1::uuid IS NULL OR e.company_id = $1)
                 AND ($2::uuid IS NULL OR e.branch_id = $2)`;
      const args = [companyId, branchId];
      if (params.active_only || params.status === 'active') {
        q += ` AND e.status = 'active'`;
      }
      if (params.department_name) {
        args.push(params.department_name);
        q += ` AND LOWER(d.name) = LOWER($${args.length})`;
      }
      const { rows } = await db.query(q, args);
      return { ok: true, data: { count: parseInt(rows[0].total_employees, 10) } };
    }
  },
  {
    name: 'list_employees',
    description: 'Lists employees within authorized company/branch scope.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        limit: { type: 'integer', minimum: 1, maximum: 100 },
        department_name: { type: 'string' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      let q = `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.status, d.name as department_name, des.title as designation_name
               FROM employees e
               LEFT JOIN departments d ON e.department_id = d.id
               LEFT JOIN designations des ON e.designation_id = des.id
               WHERE e.deleted_at IS NULL
                 AND ($1::uuid IS NULL OR e.company_id = $1)
                 AND ($2::uuid IS NULL OR e.branch_id = $2)`;
      const args = [companyId, branchId];
      if (params.department_name) {
        args.push(params.department_name);
        q += ` AND LOWER(d.name) = LOWER($${args.length})`;
      }
      args.push(params.limit || 20);
      q += ` LIMIT $${args.length}`;
      const { rows } = await db.query(q, args);
      return { ok: true, data: rows };
    }
  },
  {
    name: 'search_employees',
    description: 'Searches employees by name, employee code, or email.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 50 }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      const term = params.query ? `%${params.query.trim()}%` : '%';
      const { rows } = await db.query(
        `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.status, d.name as department_name, des.title as designation_name, u.email,
                ss.basic as base_salary
         FROM employees e
         LEFT JOIN users u ON e.user_id = u.id
         LEFT JOIN departments d ON e.department_id = d.id
         LEFT JOIN designations des ON e.designation_id = des.id
         LEFT JOIN salary_structures ss ON ss.employee_id = e.id
         WHERE e.deleted_at IS NULL
           AND ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::uuid IS NULL OR e.branch_id = $2)
           AND (
             LOWER(e.first_name) LIKE LOWER($3) OR
             LOWER(e.last_name) LIKE LOWER($3) OR
             LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER($3) OR
             LOWER(e.employee_code) LIKE LOWER($3) OR
             LOWER(u.email) LIKE LOWER($3)
           )
         LIMIT $4`,
        [companyId, branchId, term, params.limit || 20]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_employee',
    description: 'Fetches detailed record for a specific employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        employee_id: { type: 'string' },
        employee_name: { type: 'string' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      const { rows } = await db.query(
        `SELECT e.id, e.employee_code, e.first_name, e.last_name, e.status, d.name as department_name, des.title as designation_name, u.email
         FROM employees e
         LEFT JOIN users u ON e.user_id = u.id
         LEFT JOIN departments d ON e.department_id = d.id
         LEFT JOIN designations des ON e.designation_id = des.id
         WHERE e.deleted_at IS NULL
           AND ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::uuid IS NULL OR e.branch_id = $2)
           AND ($3::uuid IS NULL OR e.id = $3)
           AND ($4::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $4 || '%') OR LOWER(e.employee_code) = LOWER($4))
         LIMIT 1`,
        [companyId, branchId, params.employee_id || null, params.employee_name || null]
      );
      if (rows.length === 0) return { ok: false, error: 'NOT_FOUND', reason: 'Employee not found' };
      return { ok: true, data: rows[0] };
    }
  },
  {
    name: 'get_employee_salary',
    description: 'Retrieves current base salary structure for an employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        employee_id: { type: 'string' },
        employee_name: { type: 'string' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.id, e.employee_code, e.first_name, e.last_name, ss.basic as base_salary, ss.hra, ss.allowances
         FROM employees e
         JOIN salary_structures ss ON ss.employee_id = e.id
         WHERE e.deleted_at IS NULL
           AND ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::uuid IS NULL OR e.id = $2)
           AND ($3::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $3 || '%') OR LOWER(e.employee_code) = LOWER($3))
         LIMIT 1`,
        [companyId, params.employee_id || null, params.employee_name || null]
      );
      if (rows.length === 0) return { ok: false, error: 'NOT_FOUND', reason: 'Salary structure not found' };
      return { ok: true, data: rows[0] };
    }
  },
  {
    name: 'get_employee_salary_component',
    description: 'Retrieves a specific salary component breakdown for an employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        component: { type: 'string' },
        employee_name: { type: 'string' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.first_name, e.last_name, e.employee_code, sc.name as component_name, sc.type, ss.basic as base_salary, ss.hra
         FROM employees e
         JOIN salary_structures ss ON ss.employee_id = e.id
         CROSS JOIN salary_components sc
         WHERE e.deleted_at IS NULL
           AND ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%'))
           AND ($3::varchar IS NULL OR LOWER(sc.name) LIKE LOWER('%' || $3 || '%'))
         LIMIT 1`,
        [companyId, params.employee_name || null, params.component || null]
      );
      if (rows.length === 0) return { ok: false, error: 'NOT_FOUND', reason: 'Salary component breakdown not found' };
      return { ok: true, data: rows[0] };
    }
  },
  {
    name: 'get_salary_ranking',
    description: 'Ranks employees by basic salary.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        rank_type: { type: 'string', enum: ['highest', 'lowest'] },
        metric: { type: 'string' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const order = params.rank_type === 'lowest' ? 'ASC' : 'DESC';
      const q = `SELECT e.employee_code, e.first_name, e.last_name, d.name as department_name, ss.basic as salary_amount
                 FROM employees e
                 JOIN salary_structures ss ON ss.employee_id = e.id
                 LEFT JOIN departments d ON e.department_id = d.id
                 WHERE e.deleted_at IS NULL AND ($1::uuid IS NULL OR e.company_id = $1)
                 ORDER BY ss.basic ${order} LIMIT 10`;
      const { rows } = await db.query(q, [companyId]);
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_employee_department',
    description: 'Retrieves department information for a specific employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        employee_name: { type: 'string' }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, d.name as department_name, des.title as designation_name
         FROM employees e
         LEFT JOIN departments d ON e.department_id = d.id
         LEFT JOIN designations des ON e.designation_id = des.id
         WHERE e.deleted_at IS NULL AND ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%') OR LOWER(e.employee_code) = LOWER($2))
         LIMIT 1`,
        [companyId, params.employee_name || null]
      );
      if (rows.length === 0) return { ok: false, error: 'NOT_FOUND', reason: 'Employee department not found' };
      return { ok: true, data: rows[0] };
    }
  },
  {
    name: 'get_user_profile',
    description: "Retrieves authenticated user profile record.",
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        `SELECT u.id, u.email, u.created_at FROM users u WHERE u.id = $1`,
        [securityContext.userId]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_employee_safe_profile',
    description: 'Retrieves non-sensitive public profile of an employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { employee_name: { type: 'string' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, d.name as department_name, des.title as designation_name, e.status
         FROM employees e
         LEFT JOIN departments d ON e.department_id = d.id
         LEFT JOIN designations des ON e.designation_id = des.id
         WHERE e.deleted_at IS NULL AND ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%'))
         LIMIT 1`,
        [companyId, params.employee_name || null]
      );
      if (rows.length === 0) return { ok: false, error: 'NOT_FOUND', reason: 'Safe profile not found' };
      return { ok: true, data: rows[0] };
    }
  },
  {
    name: 'compare_employee_salaries',
    description: 'Compares basic salary and employment metrics between two employees.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: {
        employee1_name: { type: 'string' },
        employee2_name: { type: 'string' },
        metrics: { type: 'array', items: { type: 'string' } }
      },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT
           e.id,
           e.employee_code,
           CONCAT(e.first_name, ' ', e.last_name) as name,
           ss.basic as base_salary,
           ss.hra,
           d.name as department_name,
           (SELECT COUNT(*) FROM attendance a WHERE a.employee_id = e.id AND a.status = 'present') as present_days,
           (SELECT COUNT(*) FROM attendance a WHERE a.employee_id = e.id AND a.status = 'absent') as absent_days,
           (SELECT COALESCE(SUM(total_days), 0) FROM leave_requests l WHERE l.employee_id = e.id AND l.status = 'approved') as leave_days,
           (SELECT final_rating FROM employee_performances p WHERE p.employee_id = e.id ORDER BY created_at DESC LIMIT 1) as performance_rating
         FROM employees e
         LEFT JOIN salary_structures ss ON ss.employee_id = e.id
         LEFT JOIN departments d ON e.department_id = d.id
         WHERE e.deleted_at IS NULL AND ($1::uuid IS NULL OR e.company_id = $1)
           AND (
             LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%') OR LOWER(e.employee_code) = LOWER($2) OR
             LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $3 || '%') OR LOWER(e.employee_code) = LOWER($3)
           )
         LIMIT 5`,
        [companyId, params.employee1_name || '', params.employee2_name || '']
      );
      return { ok: true, data: { rows, requestedMetrics: params.metrics || ['salary'] } };
    }
  },
  {
    name: 'get_employee_tenure_analytics',
    description: 'Retrieves employee tenure statistics, average tenure in years, and tenure bucket distribution.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      const { rows } = await db.query(
        `SELECT
           COUNT(*)::int as total_employees,
           ROUND(AVG(EXTRACT(YEAR FROM AGE(CURRENT_DATE, COALESCE(joining_date, hire_date, created_at)))::numeric), 2)::float as avg_tenure_years,
           ROUND(MIN(EXTRACT(YEAR FROM AGE(CURRENT_DATE, COALESCE(joining_date, hire_date, created_at)))::numeric), 2)::float as min_tenure_years,
           ROUND(MAX(EXTRACT(YEAR FROM AGE(CURRENT_DATE, COALESCE(joining_date, hire_date, created_at)))::numeric), 2)::float as max_tenure_years,
           COUNT(CASE WHEN AGE(CURRENT_DATE, COALESCE(joining_date, hire_date, created_at)) < INTERVAL '1 year' THEN 1 END)::int as tenure_under_1_yr,
           COUNT(CASE WHEN AGE(CURRENT_DATE, COALESCE(joining_date, hire_date, created_at)) >= INTERVAL '1 year' AND AGE(CURRENT_DATE, COALESCE(joining_date, hire_date, created_at)) < INTERVAL '3 years' THEN 1 END)::int as tenure_1_to_3_yrs,
           COUNT(CASE WHEN AGE(CURRENT_DATE, COALESCE(joining_date, hire_date, created_at)) >= INTERVAL '3 years' AND AGE(CURRENT_DATE, COALESCE(joining_date, hire_date, created_at)) < INTERVAL '5 years' THEN 1 END)::int as tenure_3_to_5_yrs,
           COUNT(CASE WHEN AGE(CURRENT_DATE, COALESCE(joining_date, hire_date, created_at)) >= INTERVAL '5 years' THEN 1 END)::int as tenure_over_5_yrs
         FROM employees e
         WHERE e.deleted_at IS NULL AND e.status = 'active'
           AND ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::uuid IS NULL OR e.branch_id = $2)`,
        [companyId, branchId]
      );
      return { ok: true, data: rows[0] || null };
    }
  }
];

module.exports = employeeTools;
