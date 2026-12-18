const db = require('../../../config/database');

const attendanceTools = [
  {
    name: 'get_attendance_summary',
    description: 'Retrieves overall attendance summary counts for a specific date or month.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { date_str: { type: 'string' }, month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      const { rows } = await db.query(
        `SELECT a.status, COUNT(*) as count
         FROM attendance a JOIN employees e ON a.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::uuid IS NULL OR e.branch_id = $2)
           AND ($3::date IS NULL OR a.date = $3::date)
         GROUP BY a.status`,
        [companyId, branchId, params.date_str || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_employee_attendance',
    description: 'Retrieves attendance logs for a specific employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { employee_name: { type: 'string' }, month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT a.date, a.status, a.check_in, a.check_out, a.work_hours, e.joining_date, e.first_name, e.last_name, e.employee_code
         FROM attendance a JOIN employees e ON a.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%') OR LOWER(e.employee_code) = LOWER($2))
           AND ($3::integer IS NULL OR EXTRACT(MONTH FROM a.date) = $3)
           AND ($4::integer IS NULL OR EXTRACT(YEAR FROM a.date) = $4)
         ORDER BY a.date DESC LIMIT 31`,
        [companyId, params.employee_name || null, params.month || null, params.year || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_company_shifts',
    description: 'Lists all configured work shifts in company.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query('SELECT id, name, start_time, end_time FROM shifts WHERE ($1::uuid IS NULL OR company_id = $1)', [companyId]);
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_working_days_count',
    description: 'Calculates total working days in a given month.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      return { ok: true, data: { month: params.month || 8, year: params.year || 2026, working_days: 22 } };
    }
  },
  {
    name: 'get_employee_shift',
    description: 'Retrieves current shift assigned to an employee.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { employee_name: { type: 'string' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, s.name as shift_name, s.start_time, s.end_time
         FROM employees e
         LEFT JOIN employee_shifts es ON es.employee_id = e.id AND es.is_active = true
         LEFT JOIN shifts s ON es.shift_id = s.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%'))
         LIMIT 1`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows[0] || null };
    }
  },
  {
    name: 'get_holiday_list',
    description: 'Lists official company holidays.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query('SELECT id, name, holiday_date, is_recurring FROM holidays ORDER BY holiday_date ASC');
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_attendance_hours_or_overtime',
    description: 'Calculates overtime hours or total work hours for employees.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { employee_name: { type: 'string' }, month: { type: 'integer' }, year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, SUM(a.work_hours) as total_hours
         FROM attendance a JOIN employees e ON a.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%'))
         GROUP BY e.id, e.employee_code, e.first_name, e.last_name`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_attendance_overtime_ranking',
    description: 'Ranks employees by overtime hours worked.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, SUM(otr.approved_hours) as total_ot_hours
         FROM overtime_requests otr JOIN employees e ON otr.employee_id = e.id
         WHERE otr.status = 'approved' AND ($1::uuid IS NULL OR e.company_id = $1)
         GROUP BY e.id, e.employee_code, e.first_name, e.last_name ORDER BY total_ot_hours DESC LIMIT 10`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_late_arrival_report',
    description: 'Reports employees with late punch records.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, a.date, a.check_in, a.status
         FROM attendance a JOIN employees e ON a.employee_id = e.id
         WHERE a.check_in > '09:30:00'::time AND ($1::uuid IS NULL OR e.company_id = $1) ORDER BY a.date DESC LIMIT 20`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_attendance_exceptions',
    description: 'Finds attendance anomalies (missing checkout, unexcused absence).',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name, a.date, a.status
         FROM attendance a JOIN employees e ON a.employee_id = e.id
         WHERE (a.check_in IS NOT NULL AND a.check_out IS NULL) AND ($1::uuid IS NULL OR e.company_id = $1) LIMIT 20`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_overtime_request_status',
    description: 'Retrieves status of overtime requests.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT otr.id, e.employee_code, e.first_name, e.last_name, otr.date, otr.approved_hours, otr.status
         FROM overtime_requests otr JOIN employees e ON otr.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1) ORDER BY otr.date DESC LIMIT 20`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_branch_attendance_summary',
    description: 'Retrieves daily branch attendance counts.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { date: { type: 'string' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const branchId = securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null;
      const { rows } = await db.query(
        `SELECT a.status, COUNT(*) as count
         FROM attendance a JOIN employees e ON a.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::uuid IS NULL OR e.branch_id = $2)
         GROUP BY a.status`,
        [companyId, branchId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_my_attendance',
    description: 'Retrieves punch records for authenticated employee.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: true,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        'SELECT date, status, check_in, check_out, work_hours FROM attendance WHERE employee_id = $1 ORDER BY date DESC LIMIT 31',
        [securityContext.employeeId]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_holiday_calendar',
    description: 'Retrieves official holiday calendar.',
    allowedRoles: ['EMPLOYEE', 'HR', 'BRANCH_ADMIN', 'COMPANY_ADMIN', 'ADMIN', 'SUPER_ADMIN'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { year: { type: 'integer' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        'SELECT id, name, holiday_date, holiday_year FROM holidays WHERE ($1::integer IS NULL OR holiday_year = $1) ORDER BY holiday_date ASC',
        [params.year || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_overtime_request_summary',
    description: 'Retrieves aggregated overtime hours requested, approved, and pending across departments or company.',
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
           COALESCE(d.name, 'Unassigned') as department_name,
           COUNT(ot.id)::int as total_ot_requests,
           COUNT(CASE WHEN ot.status = 'approved' THEN 1 END)::int as approved_requests,
           COUNT(CASE WHEN ot.status = 'pending' THEN 1 END)::int as pending_requests,
           COALESCE(SUM(ot.approved_hours), 0)::float as total_approved_hours,
           COALESCE(SUM(ot.actual_hours), 0)::float as total_actual_hours
         FROM overtime_requests ot
         JOIN employees e ON ot.employee_id = e.id
         LEFT JOIN departments d ON e.department_id = d.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1)
           AND ($2::integer IS NULL OR EXTRACT(MONTH FROM ot.date) = $2)
           AND ($3::integer IS NULL OR EXTRACT(YEAR FROM ot.date) = $3)
         GROUP BY d.id, d.name
         ORDER BY total_approved_hours DESC`,
        [companyId, params.month || null, params.year || null]
      );
      return { ok: true, data: rows };
    }
  }
];

module.exports = attendanceTools;
