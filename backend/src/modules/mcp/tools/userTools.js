const db = require('../../../config/database');

const userTools = [
  {
    name: 'get_user_count',
    description: 'Retrieves total registered user accounts count in company.',
    allowedRoles: ['SUPER_ADMIN', 'COMPANY_ADMIN', 'HR'],
    isSelfService: false,
    inputSchema: {
      type: 'object',
      properties: { active_only: { type: 'boolean' } },
      additionalProperties: false
    },
    async execute(params, securityContext) {
      const companyId = securityContext.role === 'SUPER_ADMIN' ? null : securityContext.companyId;
      let q = 'SELECT COUNT(*) as count FROM users WHERE ($1::uuid IS NULL OR company_id = $1)';
      if (params.active_only) q += " AND status = 'active'";
      const { rows } = await db.query(q, [companyId]);
      return { ok: true, data: { user_count: parseInt(rows[0].count, 10) } };
    }
  }
];

module.exports = userTools;
