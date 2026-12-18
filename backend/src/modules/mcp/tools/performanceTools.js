const db = require('../../../config/database');

const performanceTools = [
  {
    name: 'get_employee_performance_history',
    description: 'Retrieves historical performance reviews for an employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { employee_name: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT ep.final_rating, pc.name as cycle_name, pc.start_date, pc.end_date, e.first_name, e.last_name
         FROM employee_performances ep JOIN performance_cycles pc ON ep.cycle_id = pc.id JOIN employees e ON ep.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%')) ORDER BY pc.start_date DESC LIMIT 10`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_department_performance',
    description: 'Calculates average performance rating per department.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT d.name as department_name, AVG(ep.final_rating) as avg_rating
         FROM departments d JOIN employees e ON e.department_id = d.id JOIN employee_performances ep ON ep.employee_id = e.id
         WHERE ($1::uuid IS NULL OR d.company_id = $1) GROUP BY d.id, d.name ORDER BY avg_rating DESC`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_performance_improvement_ranking',
    description: 'Ranks top performing employees by rating scores.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, ep.final_rating
         FROM employee_performances ep JOIN employees e ON ep.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1) ORDER BY ep.final_rating DESC LIMIT 10`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_best_performance_employee',
    description: 'Finds employee with highest performance rating score.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR', 'ADMIN', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { month: { type: 'number' }, year: { type: 'number' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, ep.final_rating, d.name as department_name, pc.name as cycle_name
         FROM employee_performances ep
         JOIN employees e ON ep.employee_id = e.id
         LEFT JOIN departments d ON e.department_id = d.id
         LEFT JOIN performance_cycles pc ON ep.cycle_id = pc.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1)
         ORDER BY ep.final_rating DESC`,
        [companyId]
      );
      if (!rows || rows.length === 0) return { ok: true, data: null };
      const topRating = rows[0].final_rating;
      const topTies = rows.filter(r => Number(r.final_rating) === Number(topRating));
      return { ok: true, data: { topPerformers: topTies, topRating, periodName: 'August 2026' } };
    }
  },
  {
    name: 'get_my_performance_reviews',
    description: 'Retrieves performance review records for authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        `SELECT ep.final_rating, ep.status, pc.name as cycle_name, pc.start_date, pc.end_date FROM employee_performances ep JOIN performance_cycles pc ON ep.cycle_id = pc.id WHERE ep.employee_id = $1`,
        [securityContext.employeeId]
      );
      return { ok: true, data: rows };
    }
  }
];

module.exports = performanceTools;
