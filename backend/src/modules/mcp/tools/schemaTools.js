const db = require('../../../config/database');

const schemaTools = [
  {
    name: 'get_table_schema',
    description: 'Retrieves column schema metadata for a table.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: { table_name: { type: 'string' } }, additionalProperties: false },
    async execute(params, securityContext) {
      const { rows } = await db.query(
        `SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1`,
        [params.table_name || 'employees']
      );
      return { ok: true, data: rows };
    }
  },
  {
    name: 'health_check',
    description: 'Checks database connectivity health.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'BRANCH_ADMIN', 'HR', 'EMPLOYEE'],
    isSelfService: false,
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    async execute(params, securityContext) {
      const { rows } = await db.query('SELECT NOW() as current_time');
      return { ok: true, data: { status: 'healthy', timestamp: rows[0].current_time } };
    }
  }
];

module.exports = schemaTools;
