const db = require('../../config/database');
const AppError = require('../../utils/AppError');

function formatBranch(b) {
  if (!b) return b;
  return {
    ...b,
    branchName: b.branch_name || b.branchName || '',
    branchCode: b.branch_code || b.branchCode || '',
    companyId: b.company_id || b.companyId || '',
    companyName: b.company_name || b.companyName || '',
  };
}

exports.createBranch = async (data, createdBy) => {
  const { companyId, branchName, branchCode, address, state, manager, phone, status = 'active' } = data;
  
  const query = `
    INSERT INTO branches (company_id, branch_name, branch_code, address, state, manager, phone, status, created_by, updated_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
    RETURNING *
  `;
  const values = [companyId, branchName, branchCode, address, state, manager || null, phone, status, createdBy];
  
  const result = await db.query(query, values);
  return formatBranch(result.rows[0]);
};

exports.getAllBranches = async (query, userCtx) => {
  const { status, search, companyId, page = 1, limit = 10 } = query;
  const offset = (page - 1) * limit;
  const values = [];
  const conditions = ['b.deleted_at IS NULL'];
  let paramCount = 1;

  // Tenant Isolation
  if (userCtx.roleName !== 'SUPER_ADMIN') {
    conditions.push(`b.company_id = $${paramCount}`);
    values.push(userCtx.companyId);
    paramCount++;
  } else if (companyId) {
    conditions.push(`b.company_id = $${paramCount}`);
    values.push(companyId);
    paramCount++;
  }

  if (status) {
    conditions.push(`b.status = $${paramCount}`);
    values.push(status);
    paramCount++;
  }

  if (search) {
    conditions.push(`(b.branch_name ILIKE $${paramCount} OR b.branch_code ILIKE $${paramCount})`);
    values.push(`%${search}%`);
    paramCount++;
  }

  const whereClause = 'WHERE ' + conditions.join(' AND ');

  const countQuery = `SELECT COUNT(*) as total FROM branches b ${whereClause}`;
  const dataQuery = `
    SELECT b.*, c.name AS company_name 
    FROM branches b
    LEFT JOIN companies c ON b.company_id = c.id
    ${whereClause} 
    ORDER BY b.created_at DESC 
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;

  const [countResult, dataResult] = await Promise.all([
    db.query(countQuery, values),
    db.query(dataQuery, [...values, limit, offset])
  ]);

  return {
    branches: dataResult.rows.map(formatBranch),
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total: parseInt(countResult.rows[0].total),
      totalPages: Math.ceil(parseInt(countResult.rows[0].total) / limit)
    }
  };
};

exports.getBranchById = async (id, userCtx) => {
  const conditions = ['b.id = $1', 'b.deleted_at IS NULL'];
  const values = [id];
  let paramCount = 2;
  
  if (userCtx.roleName !== 'SUPER_ADMIN') {
    conditions.push(`b.company_id = $${paramCount}`);
    values.push(userCtx.companyId);
    paramCount++;
  }

  const result = await db.query(`
    SELECT b.*, c.name AS company_name 
    FROM branches b 
    LEFT JOIN companies c ON b.company_id = c.id 
    WHERE ${conditions.join(' AND ')}
  `, values);

  if (result.rows.length === 0) {
    throw new AppError('Branch not found', 404);
  }
  return formatBranch(result.rows[0]);
};

exports.updateBranch = async (id, data, updatedBy, userCtx) => {
  const branch = await this.getBranchById(id, userCtx); // verifies ownership

  const fields = ['branch_name', 'branch_code', 'address', 'state', 'manager', 'phone', 'status', 'company_id'];
  const updates = [];
  const values = [];
  let paramCount = 1;

  fields.forEach(field => {
    const camelCaseField = field.replace(/_([a-z])/g, (g) => g[1].toUpperCase());
    const val = data[camelCaseField] !== undefined ? data[camelCaseField] : data[field];
    if (val !== undefined) {
      updates.push(`${field} = $${paramCount}`);
      values.push(val);
      paramCount++;
    }
  });

  if (updates.length === 0) return branch;

  updates.push(`updated_by = $${paramCount}`);
  values.push(updatedBy);
  paramCount++;
  
  updates.push(`updated_at = CURRENT_TIMESTAMP`);

  const query = `
    UPDATE branches 
    SET ${updates.join(', ')} 
    WHERE id = $${paramCount} AND deleted_at IS NULL 
    RETURNING *
  `;
  values.push(id);
  
  const result = await db.query(query, values);
  return formatBranch(result.rows[0]);
};

exports.deleteBranch = async (id, updatedBy, userCtx) => {
  const branch = await this.getBranchById(id, userCtx); // verifies ownership
  
  const query = `
    UPDATE branches 
    SET deleted_at = CURRENT_TIMESTAMP, updated_by = $1, updated_at = CURRENT_TIMESTAMP 
    WHERE id = $2 AND deleted_at IS NULL
  `;
  const result = await db.query(query, [updatedBy, id]);
  return { id };
};
