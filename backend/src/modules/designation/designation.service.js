const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const { isBranchAdmin } = require('../../utils/roleUtils');

/**
 * Creates a designation record
 */
exports.createDesignation = async (data, createdBy, userCtx) => {
  const { title, departmentId } = data;

  // 1) Verify department exists and get company/branch info
  const deptCheck = await db.query(
    `SELECT id, company_id, branch_id FROM departments WHERE id = $1 AND deleted_at IS NULL`,
    [departmentId]
  );
  if (deptCheck.rows.length === 0) {
    throw new AppError('Department not found', 404);
  }
  const dept = deptCheck.rows[0];

  try {
    await db.query('BEGIN');

    // Check if designation with same title already exists in this department (active or soft-deleted)
    const existingRes = await db.query(
      `SELECT * FROM designations
       WHERE department_id = $1 AND LOWER(title) = LOWER($2)
       ORDER BY deleted_at NULLS FIRST, created_at DESC
       LIMIT 1`,
      [departmentId, title.trim()]
    );

    if (existingRes.rows.length > 0) {
      const existing = existingRes.rows[0];
      const reactivated = await db.query(
        `UPDATE designations
         SET title = $1,
             company_id = COALESCE($2, company_id),
             branch_id = COALESCE($3, branch_id),
             deleted_at = NULL,
             updated_by = $4,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $5
         RETURNING *`,
        [title.trim(), dept.company_id, dept.branch_id, createdBy, existing.id]
      );
      await db.query('COMMIT');
      return reactivated.rows[0];
    }

    // Generate Designation Code (e.g. DES001)
    const seqQuery = `
      SELECT designation_code 
      FROM designations 
      WHERE designation_code ~ '^DES[0-9]+$' 
      ORDER BY CAST(REGEXP_REPLACE(designation_code, '^[^0-9]+', '') AS INTEGER) DESC 
      LIMIT 1
    `;
    const { rows: seqRows } = await db.query(seqQuery);
    
    let nextNum = 1;
    if (seqRows.length > 0) {
      const match = seqRows[0].designation_code.match(/^DES(\d+)$/);
      if (match) {
        nextNum = parseInt(match[1], 10) + 1;
      }
    }

    let designationCode;
    while (true) {
      designationCode = `DES${String(nextNum).padStart(3, '0')}`;
      const codeExists = await db.query('SELECT 1 FROM designations WHERE designation_code = $1 LIMIT 1', [designationCode]);
      if (codeExists.rows.length === 0) break;
      nextNum++;
    }

    const query = `
      INSERT INTO designations (designation_code, title, department_id, level, created_by, updated_by, company_id, branch_id)
      VALUES ($1, $2, $3, $4, $5, $5, $6, $7)
      RETURNING *
    `;
    const values = [designationCode, title.trim(), departmentId, null, createdBy, dept.company_id, dept.branch_id];
    
    const { rows } = await db.query(query, values);
    
    await db.query('COMMIT');
    return rows[0];
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
};

/**
 * Retrieves a paginated, sorted, filtered, and searched list of designations.
 */
exports.getAllDesignations = async (queryParam, userCtx) => {
  const {
    page = 1,
    limit = 10,
    search,
    departmentId,
    sortBy = 'created_at',
    sortOrder = 'desc'
  } = queryParam;

  const offset = (page - 1) * limit;
  const values = [];
  let paramCount = 1;
  const conditions = ['des.deleted_at IS NULL'];
  if (userCtx && isBranchAdmin(userCtx.roleName) && userCtx.id) {
    conditions.push(`des.created_by = $${paramCount}`);
    values.push(userCtx.id);
    paramCount++;
  }

  // 1) Search
  if (search) {
    conditions.push(`(
      des.title ILIKE $${paramCount} OR 
      des.designation_code ILIKE $${paramCount}
    )`);
    values.push(`%${search}%`);
    paramCount++;
  }

  // 2) Department Filter
  if (departmentId) {
    conditions.push(`des.department_id = $${paramCount}`);
    values.push(departmentId);
    paramCount++;
  }

  const whereClause = 'WHERE ' + conditions.join(' AND ');

  // 3) Sorting whitelist
  const allowedSortColumns = {
    designation_code: 'des.designation_code',
    title: 'des.title',
    level: 'des.level',
    created_at: 'des.created_at'
  };
  
  const orderByColumn = allowedSortColumns[sortBy] || 'des.created_at';
  const orderDirection = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const countQuery = `
    SELECT COUNT(*) as total 
    FROM designations des
    ${whereClause}
  `;

  const dataQuery = `
    SELECT 
      des.id, des.designation_code, des.title, des.level, 
      des.created_at, des.updated_at,
      d.id as department_id, d.name as department_name
    FROM designations des
    LEFT JOIN departments d ON des.department_id = d.id
    ${whereClause}
    ORDER BY ${orderByColumn} ${orderDirection}
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;

  const dataValues = [...values, limit, offset];

  const [countResult, dataResult] = await Promise.all([
    db.query(countQuery, values),
    db.query(dataQuery, dataValues)
  ]);

  const total = parseInt(countResult.rows[0].total, 10);
  const totalPages = Math.ceil(total / limit);

  return {
    designations: dataResult.rows,
    pagination: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total,
      totalPages
    }
  };
};

/**
 * Retrieves a single designation by ID.
 */
exports.getDesignationById = async (id, userCtx) => {
  const query = `
    SELECT 
      des.id, des.designation_code, des.title, des.level, 
      des.created_at, des.updated_at,
      d.id as department_id, d.name as department_name
    FROM designations des
    LEFT JOIN departments d ON des.department_id = d.id
    WHERE des.id = $1 AND des.deleted_at IS NULL
  `;
  
  const { rows } = await db.query(query, [id]);
  
  if (rows.length === 0) {
    throw new AppError('Designation not found', 404);
  }
  
  return rows[0];
};

/**
 * Updates a designation
 */
exports.updateDesignation = async (id, data, updatedBy, userCtx) => {
  await this.getDesignationById(id, userCtx); // Check existence
  
  if (data.departmentId) {
    // Verify new department exists
    const deptCheck = await db.query('SELECT id FROM departments WHERE id = $1 AND deleted_at IS NULL', [data.departmentId]);
    if (deptCheck.rows.length === 0) {
      throw new AppError('Department not found', 404);
    }
  }

  const fieldsToUpdate = [
    'title', 'department_id'
  ];

  const updates = [];
  const values = [];
  let paramCount = 1;

  fieldsToUpdate.forEach(field => {
    const camelCaseField = field.replace(/_([a-z])/g, (g) => g[1].toUpperCase());
    if (data[camelCaseField] !== undefined) {
      updates.push(`${field} = $${paramCount}`);
      values.push(data[camelCaseField]);
      paramCount++;
    }
  });

  if (updates.length > 0) {
    updates.push(`updated_by = $${paramCount}`);
    values.push(updatedBy);
    paramCount++;

    updates.push(`updated_at = CURRENT_TIMESTAMP`);

    const updateQuery = `
      UPDATE designations 
      SET ${updates.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `;
    values.push(id);
    
    try {
      await db.query(updateQuery, values);
    } catch (error) {
      if (error.code === '23505') {
        if (error.constraint === 'designations_designation_code_key') {
          throw new AppError('Designation code already exists', 409);
        }
        if (error.constraint === 'unique_department_title') {
          throw new AppError('Designation title already exists in this department', 409);
        }
      }
      throw error;
    }
  }

  // Fetch and return the joined record
  return await this.getDesignationById(id, userCtx);
};

/**
 * Soft deletes a designation
 */
exports.deleteDesignation = async (id, updatedBy, userCtx) => {
  await this.getDesignationById(id, userCtx); // Check existence

  const deleteQuery = `
    UPDATE designations
    SET deleted_at = CURRENT_TIMESTAMP, updated_by = $1, updated_at = CURRENT_TIMESTAMP
    WHERE id = $2
  `;
  await db.query(deleteQuery, [updatedBy, id]);
  return { id };
};
