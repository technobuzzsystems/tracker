const db = require('../../../config/database');

const documentTools = [
  {
    name: 'get_employee_document_status',
    description: 'Checks uploaded employee document status.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { employee_name: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT ed.file_name, ed.status, e.first_name, e.last_name
         FROM employee_documents ed JOIN employees e ON ed.employee_id = e.id
         WHERE ($1::uuid IS NULL OR e.company_id = $1) AND ($2::varchar IS NULL OR LOWER(CONCAT(e.first_name, ' ', e.last_name)) LIKE LOWER('%' || $2 || '%'))`,
        [companyId, params.employee_name || null]
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'get_missing_mandatory_documents',
    description: 'Lists employees missing mandatory HR compliance documents.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      const { rows } = await db.query(
        `SELECT e.employee_code, e.first_name, e.last_name
         FROM employees e WHERE e.deleted_at IS NULL AND ($1::uuid IS NULL OR e.company_id = $1)
           AND e.id NOT IN (SELECT DISTINCT employee_id FROM employee_documents) LIMIT 10`,
        [companyId]
      );
      return { ok: true, data: rows };
    }
  }
];

module.exports = documentTools;
