const db = require('../../../config/database');

const payrollTools = [
  {
    name: 'get_payroll',
    description: 'Retrieves total payroll expenditure for a specific month and year.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || 8;
      const year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT SUM(pr.total_gross) as total_gross, SUM(pr.total_deductions) as total_deductions, SUM(pr.total_net) as total_net
         FROM payroll_runs pr WHERE ($1::uuid IS NULL OR pr.company_id = $1) AND pr.pay_month = $2 AND pr.pay_year = $3`,
        [companyId, month, year]
      );
      return { ok: true, data: rows[0] || { total_gross: 0, total_deductions: 0, total_net: 0 } };
    }
  },
  {
    name: 'get_payroll_summary',
    description: 'Retrieves summary breakdown of company payroll run.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || 8;
      const year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT status, total_employees, total_gross, total_net
         FROM payroll_runs WHERE ($1::uuid IS NULL OR company_id = $1) AND pay_month = $2 AND pay_year = $3 LIMIT 1`,
        [companyId, month, year]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'compare_payroll_months',
    description: 'Compares total payroll expenditures between two months.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month1: { type: 'integer' }, year1: { type: 'integer' }, month2: { type: 'integer' }, year2: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const m1 = params.month1 || 7, y1 = params.year1 || 2026;
      const m2 = params.month2 || 8, y2 = params.year2 || 2026;
      const { rows } = await db.query(
        `SELECT pr.pay_month, pr.pay_year, SUM(pr.total_net) as net_payout, SUM(pr.total_gross) as gross_payout
         FROM payroll_runs pr WHERE ($1::uuid IS NULL OR pr.company_id = $1)
           AND ((pr.pay_month = $2 AND pr.pay_year = $3) OR (pr.pay_month = $4 AND pr.pay_year = $5))
         GROUP BY pr.pay_month, pr.pay_year ORDER BY pr.pay_year, pr.pay_month`,
        [companyId, m1, y1, m2, y2]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_employee_payroll',
    description: 'Retrieves specific payroll details for an employee for a given month/year.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { employee_name: { type: 'string' }, month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT p.*, e.first_name, e.last_name, e.employee_code, pr.pay_month, pr.pay_year
         FROM payslips p
         JOIN payroll_runs pr ON p.payroll_run_id = pr.id
         JOIN employees e ON p.employee_id = e.id
         WHERE ($1::uuid IS NULL OR pr.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%') OR LOWER(e.employee_code) = LOWER($2))
           AND ($3::integer IS NULL OR pr.pay_month = $3)
           AND ($4::integer IS NULL OR pr.pay_year = $4)
         LIMIT 1`,
        [companyId, params.employee_name || null, params.month || null, params.year || null]
      );
      if (rows.length === 0) return { ok: false, error: 'NOT_FOUND', reason: 'Employee payslip record not found' };
      return { ok: true, data: rows[0] };
    }
  },
  {
    name: 'get_highest_payroll_department',
    description: 'Finds department with highest total payroll expenditure.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || 8, year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT d.name as department_name, SUM(p.net_salary) as total_net_payout
         FROM payslips p
         JOIN payroll_runs pr ON p.payroll_run_id = pr.id
         JOIN employees e ON p.employee_id = e.id
         JOIN departments d ON e.department_id = d.id
         WHERE ($1::uuid IS NULL OR pr.company_id = $1) AND pr.pay_month = $2 AND pr.pay_year = $3
         GROUP BY d.id, d.name ORDER BY total_net_payout DESC LIMIT 1`,
        [companyId, month, year]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_highest_salary_employee',
    description: 'Finds employee with highest salary payout in a given month.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || 8, year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, p.net_salary, p.gross_salary
         FROM payslips p
         JOIN payroll_runs pr ON p.payroll_run_id = pr.id
         JOIN employees e ON p.employee_id = e.id
         WHERE ($1::uuid IS NULL OR pr.company_id = $1) AND pr.pay_month = $2 AND pr.pay_year = $3
         ORDER BY p.net_salary DESC LIMIT 1`,
        [companyId, month, year]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_latest_finalized_payroll',
    description: 'Retrieves information regarding the most recently finalized payroll run.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT * FROM payroll_runs WHERE ($1::uuid IS NULL OR company_id = $1) AND status::varchar IN ('paid', 'completed', 'approved', 'processed') ORDER BY pay_year DESC, pay_month DESC LIMIT 1`,
        [companyId]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'list_salary_components',
    description: 'Lists all available salary components.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { component_type: { type: 'string' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT id, name, type, is_active FROM salary_components WHERE ($1::uuid IS NULL OR company_id = $1) ORDER BY name ASC`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_employee_salary_components',
    description: 'Lists salary component breakdown for an employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { employee_name: { type: 'string' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, ss.basic, ss.hra, ss.allowances
         FROM employees e
         JOIN salary_structures ss ON ss.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%'))
         LIMIT 1`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_employee_payslip',
    description: 'Retrieves full payslip breakdowns.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { employee_name: { type: 'string' }, month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT p.*, e.first_name, e.last_name, e.employee_code, pr.pay_month, pr.pay_year
         FROM payslips p
         JOIN payroll_runs pr ON p.payroll_run_id = pr.id
         JOIN employees e ON p.employee_id = e.id
         WHERE ($1::uuid IS NULL OR pr.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%') OR LOWER(e.employee_code) = LOWER($2))
           AND ($3::integer IS NULL OR pr.pay_month = $3)
           AND ($4::integer IS NULL OR pr.pay_year = $4)
         LIMIT 1`,
        [companyId, params.employee_name || null, params.month || null, params.year || null]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_payroll_employee_breakdown',
    description: 'Retrieves employee-wise breakdown of payroll costs.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || 8, year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, p.gross_salary, p.total_deductions, p.net_salary
         FROM payslips p
         JOIN payroll_runs pr ON p.payroll_run_id = pr.id
         JOIN employees e ON p.employee_id = e.id
         WHERE ($1::uuid IS NULL OR pr.company_id = $1) AND pr.pay_month = $2 AND pr.pay_year = $3 LIMIT 20`,
        [companyId, month, year]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_payroll_department_breakdown',
    description: 'Retrieves department-wise breakdown of payroll costs.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || 8, year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT d.name as department_name, COUNT(p.id) as employee_count, SUM(p.gross_salary) as total_gross, SUM(p.net_salary) as total_net
         FROM payslips p
         JOIN payroll_runs pr ON p.payroll_run_id = pr.id
         JOIN employees e ON p.employee_id = e.id
         JOIN departments d ON e.department_id = d.id
         WHERE ($1::uuid IS NULL OR pr.company_id = $1) AND pr.pay_month = $2 AND pr.pay_year = $3
         GROUP BY d.id, d.name ORDER BY total_net DESC`,
        [companyId, month, year]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_payroll_component_breakdown',
    description: 'Retrieves component-wise breakdown of company payroll.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || 8, year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT SUM(pr.total_gross) as gross, SUM(pr.total_deductions) as deductions, SUM(pr.total_net) as net
         FROM payroll_runs pr WHERE ($1::uuid IS NULL OR pr.company_id = $1) AND pr.pay_month = $2 AND pr.pay_year = $3`,
        [companyId, month, year]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_year_to_date_payroll',
    description: 'Calculates year-to-date cumulative payroll expenditure.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT SUM(pr.total_gross) as ytd_gross, SUM(pr.total_deductions) as ytd_deductions, SUM(pr.total_net) as ytd_net
         FROM payroll_runs pr WHERE ($1::uuid IS NULL OR pr.company_id = $1) AND pr.pay_year = $2`,
        [companyId, year]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_employee_year_to_date_payroll',
    description: 'Calculates year-to-date cumulative payroll earnings for an employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { employee_name: { type: 'string' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, SUM(p.gross_salary) as ytd_gross, SUM(p.net_salary) as ytd_net
         FROM payslips p
         JOIN payroll_runs pr ON p.payroll_run_id = pr.id
         JOIN employees e ON p.employee_id = e.id
         WHERE ($1::uuid IS NULL OR pr.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%'))
           AND pr.pay_year = $3
         GROUP BY e.id, e.employee_code, e.first_name, e.last_name`,
        [companyId, params.employee_name || null, year]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_lop_summary',
    description: 'Calculates Loss of Pay (LOP) deductions summary for a month/year.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || 8, year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, p.lop_days, p.lop_deduction
         FROM payslips p
         JOIN payroll_runs pr ON p.payroll_run_id = pr.id
         JOIN employees e ON p.employee_id = e.id
         WHERE ($1::uuid IS NULL OR pr.company_id = $1) AND pr.pay_month = $2 AND pr.pay_year = $3 AND p.lop_days > 0`,
        [companyId, month, year]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_payroll_exceptions',
    description: 'Identifies payroll exceptions or anomalies.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || 8, year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, p.net_salary
         FROM payslips p
         JOIN payroll_runs pr ON p.payroll_run_id = pr.id
         JOIN employees e ON p.employee_id = e.id
         WHERE ($1::uuid IS NULL OR pr.company_id = $1) AND pr.pay_month = $2 AND pr.pay_year = $3 AND p.net_salary <= 0`,
        [companyId, month, year]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_company_payroll_summary',
    description: 'Retrieves company-wide payroll processing summary.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const month = params.month || 8, year = params.year || 2026;
      const { rows } = await db.query(
        `SELECT status, total_employees, total_gross, total_net, pay_month, pay_year
         FROM payroll_runs WHERE ($1::uuid IS NULL OR company_id = $1) AND pay_month = $2 AND pay_year = $3 LIMIT 1`,
        [companyId, month, year]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_my_payslip',
    description: 'Retrieves payslip for authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        `SELECT p.*, pr.pay_month, pr.pay_year FROM payslips p JOIN payroll_runs pr ON p.payroll_run_id = pr.id WHERE p.employee_id = $1 AND ($2::integer IS NULL OR pr.pay_month = $2) AND ($3::integer IS NULL OR pr.pay_year = $3) ORDER BY pr.pay_year DESC, pr.pay_month DESC LIMIT 1`,
        [securityContext.employeeId, params.month || null, params.year || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_salary_distribution_stats',
    description: 'Retrieves department and company level min, max, median, and average salary metrics.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { department_name: { type: 'string' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT
           COALESCE(d.name, 'Unassigned') as department_name,
           COUNT(ss.id)::int as employee_count,
           ROUND(MIN(ss.basic), 2)::float as min_salary,
           ROUND(MAX(ss.basic), 2)::float as max_salary,
           ROUND(AVG(ss.basic), 2)::float as avg_salary,
           ROUND(PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY ss.basic)::numeric, 2)::float as median_salary
         FROM salary_structures ss
         JOIN employees e ON ss.employee_id = e.id
         LEFT JOIN departments d ON e.department_id = d.id
         WHERE e.deleted_at IS NULL AND e.status = 'active'
           AND ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(d.name) = LOWER($2))
         GROUP BY d.id, d.name
         ORDER BY avg_salary DESC`,
        [companyId, params.department_name || null]
      );
      return { ok: true, data: rows };
    }
  }
];

module.exports = payrollTools;
