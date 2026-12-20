const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const { isBranchAdmin } = require('../../utils/roleUtils');

/**
 * Creates a department record
 * @param {Object} data Department data
 * @param {string} createdBy UUID of the user performing the creation
 * @returns {Object} Created department data
 */
exports.createDepartment = async (data, createdBy, userCtx) => {
  const { name, description } = data;
  const companyId = data.companyId || userCtx?.companyId || null;
  const branchId = data.branchId || userCtx?.branchId || null;
  
  try {
    await db.query('BEGIN');

    // Check if department with same name already exists (active or soft-deleted)
    const existingRes = await db.query(
      `SELECT * FROM departments
       WHERE LOWER(name) = LOWER($1)
         AND ($2::uuid IS NULL OR company_id = $2 OR company_id IS NULL)
       ORDER BY deleted_at NULLS FIRST, created_at DESC
       LIMIT 1`,
      [name.trim(), companyId]
    );

    if (existingRes.rows.length > 0) {
      const existing = existingRes.rows[0];
      const reactivated = await db.query(
        `UPDATE departments
         SET name = $1,
             description = COALESCE($2, description),
             company_id = COALESCE($3, company_id),
             branch_id = COALESCE($4, branch_id),
             deleted_at = NULL,
             updated_by = $5,
             updated_at = CURRENT_TIMESTAMP
         WHERE id = $6
         RETURNING *`,
        [name.trim(), description || null, companyId, branchId, createdBy, existing.id]
      );
      await db.query('COMMIT');
      return reactivated.rows[0];
    }

    // Generate Department Code globally (departments_department_code_key is a global unique constraint)
    const seqQuery = `
      SELECT department_code 
      FROM departments 
      WHERE department_code ~ '^DEP[0-9]+$'
      ORDER BY CAST(REGEXP_REPLACE(department_code, '^[^0-9]+', '') AS INTEGER) DESC 
      LIMIT 1
    `;
    const { rows: seqRows } = await db.query(seqQuery);
    
    let nextNum = 1;
    if (seqRows.length > 0) {
      const match = seqRows[0].department_code.match(/^DEP(\d+)$/);
      if (match) {
        nextNum = parseInt(match[1], 10) + 1;
      }
    }

    let departmentCode;
    while (true) {
      departmentCode = `DEP${String(nextNum).padStart(3, '0')}`;
      const codeExists = await db.query('SELECT 1 FROM departments WHERE department_code = $1 LIMIT 1', [departmentCode]);
      if (codeExists.rows.length === 0) break;
      nextNum++;
    }

    const query = `
      INSERT INTO departments (department_code, name, description, created_by, updated_by, company_id, branch_id)
      VALUES ($1, $2, $3, $4, $4, $5, $6)
      RETURNING *
    `;
    const values = [departmentCode, name.trim(), description || null, createdBy, companyId, branchId];
    
    const { rows } = await db.query(query, values);
    
    await db.query('COMMIT');
    return rows[0];
  } catch (error) {
    await db.query('ROLLBACK');
    throw error;
  }
};

/**
 * Retrieves a paginated, sorted, and searched list of departments.
 */
exports.getAllDepartments = async (queryParam, userCtx) => {
  const {
    page = 1,
    limit = 10,
    search,
    sortBy = 'created_at',
    sortOrder = 'desc'
  } = queryParam;

  const offset = (page - 1) * limit;
  const values = [];
  let paramCount = 1;
  const conditions = ['deleted_at IS NULL'];
  if (userCtx && userCtx.roleName !== 'SUPER_ADMIN' && userCtx.companyId) {
    conditions.push(`company_id = $${paramCount}`);
    values.push(userCtx.companyId);
    paramCount++;
    if (isBranchAdmin(userCtx.roleName) && userCtx.id) {
      conditions.push(`created_by = $${paramCount}`);
      values.push(userCtx.id);
      paramCount++;
    }
  } else if (queryParam.companyId) {
    conditions.push(`company_id = $${paramCount}`);
    values.push(queryParam.companyId);
    paramCount++;
  }
  if (userCtx && (userCtx.roleName === 'BRANCH_ADMIN' || userCtx.roleName === 'Branch Admin') && userCtx.branchId) {
    conditions.push(`branch_id = $${paramCount}`);
    values.push(userCtx.branchId);
    paramCount++;
  } else if (queryParam.branchId) {
    conditions.push(`branch_id = $${paramCount}`);
    values.push(queryParam.branchId);
    paramCount++;
  }

  // 1) Search
  if (search) {
    conditions.push(`(
      name ILIKE $${paramCount} OR 
      department_code ILIKE $${paramCount}
    )`);
    values.push(`%${search}%`);
    paramCount++;
  }

  const whereClause = 'WHERE ' + conditions.join(' AND ');

  // 2) Sorting whitelist
  const allowedSortColumns = {
    name: 'name',
    department_code: 'department_code',
    created_at: 'created_at'
  };
  
  const orderByColumn = allowedSortColumns[sortBy] || 'created_at';
  const orderDirection = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  const countQuery = `
    SELECT COUNT(*) as total 
    FROM departments
    ${whereClause}
  `;

  const dataQuery = `
    SELECT *
    FROM departments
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
    departments: dataResult.rows,
    pagination: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total,
      totalPages
    }
  };
};

/**
 * Retrieves a single department by ID.
 */
exports.getDepartmentById = async (id, userCtx) => {
  const { isSuperAdmin, isBranchAdmin, normalizeRole } = require('../../utils/roleUtils');
  const values = [id];
  const conditions = ['id = $1', 'deleted_at IS NULL'];
  const role = normalizeRole(userCtx?.roleName || userCtx?.role);

  if (userCtx && !isSuperAdmin(role) && userCtx.companyId) {
    values.push(userCtx.companyId);
    conditions.push(`company_id = $${values.length}`);
  }
  if (userCtx && isBranchAdmin(role) && userCtx.branchId) {
    values.push(userCtx.branchId);
    conditions.push(`branch_id = $${values.length}`);
  }

  const query = `
    SELECT *
    FROM departments
    WHERE ${conditions.join(' AND ')}
  `;

  const { rows } = await db.query(query, values);

  if (rows.length === 0) {
    throw new AppError('Department not found', 404);
  }

  return rows[0];
};

/**
 * Updates a department
 */
exports.updateDepartment = async (id, data, updatedBy, userCtx) => {
  await this.getDepartmentById(id, userCtx); // Check existence
  
  const fieldsToUpdate = [
    'name', 'description'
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
      UPDATE departments 
      SET ${updates.join(', ')}
      WHERE id = $${paramCount}
      RETURNING *
    `;
    values.push(id);
    
    try {
      const { rows } = await db.query(updateQuery, values);
      return rows[0];
    } catch (error) {
      if (error.code === '23505') {
        if (error.constraint === 'departments_department_code_key') {
          throw new AppError('Department code already exists', 409);
        }
        if (error.constraint === 'departments_name_key') {
          throw new AppError('Department name already exists', 409);
        }
      }
      throw error;
    }
  }

  // Fetch and return the unmodified record if no updates provided
  return await this.getDepartmentById(id, userCtx);
};

/**
 * Soft deletes a department
 */
exports.deleteDepartment = async (id, updatedBy, userCtx) => {
  await this.getDepartmentById(id, userCtx); // Check existence

  const deleteQuery = `
    UPDATE departments
    SET deleted_at = CURRENT_TIMESTAMP, updated_by = $1, updated_at = CURRENT_TIMESTAMP
    WHERE id = $2
  `;
  await db.query(deleteQuery, [updatedBy, id]);
  return { id };
};
