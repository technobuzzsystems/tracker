const db = require('../../config/database');
const AppError = require('../../utils/AppError');

exports.createCompany = async (data, createdBy) => {
  const { name, gstNo, panNo, pfNo, esiNo, address, email, phone, status = 'active' } = data;
  
  const query = `
    INSERT INTO companies (name, gst_no, pan_no, pf_no, esi_no, address, email, phone, status, created_by, updated_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $10)
    RETURNING *
  `;
  const values = [name, gstNo, panNo, pfNo, esiNo, address, email, phone, status, createdBy];
  
  const result = await db.query(query, values);
  return result.rows[0];
};

exports.getAllCompanies = async (query, user) => {
  const { status, search, page = 1, limit = 10 } = query;
  const offset = (page - 1) * limit;
  const values = [];
  const conditions = ['deleted_at IS NULL'];
  let paramCount = 1;

  // Tenant isolation
  if (user && user.role !== 'SUPER_ADMIN') {
    conditions.push(`id = $${paramCount}`);
    values.push(user.company_id);
    paramCount++;
  }

  if (status) {
    conditions.push(`status = $${paramCount}`);
    values.push(status);
    paramCount++;
  }

  if (search) {
    conditions.push(`(name ILIKE $${paramCount} OR email ILIKE $${paramCount})`);
    values.push(`%${search}%`);
    paramCount++;
  }

  const whereClause = 'WHERE ' + conditions.join(' AND ');

  const countQuery = `SELECT COUNT(*) as total FROM companies ${whereClause}`;
  const dataQuery = `
    SELECT * FROM companies 
    ${whereClause} 
    ORDER BY created_at DESC 
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;

  const [countResult, dataResult] = await Promise.all([
    db.query(countQuery, values),
    db.query(dataQuery, [...values, limit, offset])
  ]);

  return {
    companies: dataResult.rows,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total: parseInt(countResult.rows[0].total),
      totalPages: Math.ceil(parseInt(countResult.rows[0].total) / limit)
    }
  };
};

exports.getCompanyById = async (id) => {
  const result = await db.query('SELECT * FROM companies WHERE id = $1 AND deleted_at IS NULL', [id]);
  if (result.rows.length === 0) {
    throw new AppError('Company not found', 404);
  }
  return result.rows[0];
};

exports.updateCompany = async (id, data, updatedBy) => {
  const fields = ['name', 'gst_no', 'pan_no', 'pf_no', 'esi_no', 'address', 'email', 'phone', 'status'];
  const updates = [];
  const values = [];
  let paramCount = 1;

  fields.forEach(field => {
    const camelCaseField = field.replace(/_([a-z])/g, (g) => g[1].toUpperCase());
    if (data[camelCaseField] !== undefined) {
      updates.push(`${field} = $${paramCount}`);
      values.push(data[camelCaseField]);
      paramCount++;
    }
  });

  if (updates.length === 0) return this.getCompanyById(id);

  updates.push(`updated_by = $${paramCount}`);
  values.push(updatedBy);
  paramCount++;
  
  updates.push(`updated_at = CURRENT_TIMESTAMP`);

  const query = `
    UPDATE companies 
    SET ${updates.join(', ')} 
    WHERE id = $${paramCount} AND deleted_at IS NULL 
    RETURNING *
  `;
  values.push(id);
  
  const result = await db.query(query, values);
  if (result.rows.length === 0) {
    throw new AppError('Company not found', 404);
  }
  return result.rows[0];
};

exports.deleteCompany = async (id, updatedBy) => {
  const query = `
    UPDATE companies 
    SET deleted_at = CURRENT_TIMESTAMP, updated_by = $1, updated_at = CURRENT_TIMESTAMP 
    WHERE id = $2 AND deleted_at IS NULL
  `;
  const result = await db.query(query, [updatedBy, id]);
  if (result.rowCount === 0) {
    throw new AppError('Company not found', 404);
  }
  return { id };
};

exports.getPayslipSettings = async (companyId) => {
  const query = companyId 
    ? 'SELECT * FROM payslip_display_settings WHERE company_id = $1'
    : 'SELECT * FROM payslip_display_settings WHERE company_id IS NULL';
  const params = companyId ? [companyId] : [];
  
  let result = await db.query(query, params);
  
  if (result.rows.length === 0) {
    const insertQuery = companyId 
      ? 'INSERT INTO payslip_display_settings (company_id) VALUES ($1) RETURNING *'
      : 'INSERT INTO payslip_display_settings (company_id) VALUES (NULL) RETURNING *';
    result = await db.query(insertQuery, params);
  }
  
  return result.rows[0];
};

exports.updatePayslipSettings = async (companyId, data) => {
  await exports.getPayslipSettings(companyId); // ensure exists
  
  const fields = [
    'show_basic', 'show_hra', 'show_medical', 'show_travel', 
    'show_other_allowances', 'show_overtime', 'show_gross', 
    'show_pf', 'show_esi', 'show_professional_tax', 
    'show_unpaid_leaves', 'show_total_deductions',
    'custom_settings'
  ];
  
  const updates = [];
  const values = [];
  let paramCount = 1;
  
  fields.forEach(field => {
    if (data[field] !== undefined) {
      updates.push(`${field} = $${paramCount}`);
      values.push(data[field]);
      paramCount++;
    }
  });
  
  if (updates.length === 0) return await exports.getPayslipSettings(companyId);
  
  updates.push(`updated_at = CURRENT_TIMESTAMP`);
  
  const updateQuery = companyId
    ? `UPDATE payslip_display_settings SET ${updates.join(', ')} WHERE company_id = $${paramCount} RETURNING *`
    : `UPDATE payslip_display_settings SET ${updates.join(', ')} WHERE company_id IS NULL RETURNING *`;
  
  if (companyId) values.push(companyId);
  
  const result = await db.query(updateQuery, values);
  return result.rows[0];
};

exports.ensureTenantColumns = async () => {
  await db.query(`
    ALTER TABLE companies
      ADD COLUMN IF NOT EXISTS company_code VARCHAR(32),
      ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS plan_type VARCHAR(50) DEFAULT 'standard',
      ADD COLUMN IF NOT EXISTS max_employees INTEGER DEFAULT 100,
      ADD COLUMN IF NOT EXISTS subscription_expires_at TIMESTAMPTZ,
      ADD COLUMN IF NOT EXISTS sms_config JSONB;
  `);
  await db.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_companies_company_code_unique
    ON companies (UPPER(company_code))
    WHERE company_code IS NOT NULL AND deleted_at IS NULL;
  `);
};

exports.onboardCustomer = async (payload, createdBy) => {
  const bcrypt = require('bcrypt');
  await exports.ensureTenantColumns();

  const {
    company_name,
    company_code,
    branch_name = 'Head Office',
    admin_email,
    admin_password,
    admin_name = 'Company Admin',
    plan_type = 'standard',
    max_employees = 100,
  } = payload || {};

  if (!company_name || !company_code || !admin_email || !admin_password) {
    throw new AppError('company_name, company_code, admin_email, and admin_password are required.', 400);
  }

  const normalizedCode = String(company_code).trim().toUpperCase();
  const normalizedEmail = String(admin_email).trim().toLowerCase();

  const existingCode = await db.query(
    'SELECT id FROM companies WHERE UPPER(company_code) = $1 AND deleted_at IS NULL',
    [normalizedCode]
  );
  if (existingCode.rows.length > 0) {
    throw new AppError(`Company code "${normalizedCode}" is already in use.`, 409);
  }

  const existingUser = await db.query(
    'SELECT id FROM users WHERE LOWER(email) = $1 AND deleted_at IS NULL',
    [normalizedEmail]
  );
  if (existingUser.rows.length > 0) {
    throw new AppError(`Admin email "${normalizedEmail}" is already registered.`, 409);
  }

  const passwordHash = await bcrypt.hash(String(admin_password), 12);

  await db.query('BEGIN');
  try {
    const compRes = await db.query(
      `INSERT INTO companies (name, company_code, is_active, plan_type, max_employees, created_by, updated_by)
       VALUES ($1, $2, true, $3, $4, $5, $5)
       RETURNING id, name, company_code, is_active, plan_type, max_employees, created_at`,
      [String(company_name).trim(), normalizedCode, plan_type, max_employees, createdBy]
    );
    const company = compRes.rows[0];

    const branchRes = await db.query(
      `INSERT INTO branches (company_id, name, is_head_office, created_by, updated_by)
       VALUES ($1, $2, true, $3, $3)
       RETURNING id, name`,
      [company.id, String(branch_name).trim(), createdBy]
    );
    const branch = branchRes.rows[0];

    const roleRes = await db.query(`SELECT id FROM roles WHERE UPPER(name) = 'COMPANY_ADMIN' LIMIT 1`);
    const roleId = roleRes.rows[0]?.id || null;

    const userRes = await db.query(
      `INSERT INTO users (email, password_hash, role_id, company_id, branch_id, is_active, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, true, $6, $6)
       RETURNING id, email, role_id, company_id, branch_id`,
      [normalizedEmail, passwordHash, roleId, company.id, branch.id, createdBy]
    );
    const adminUser = userRes.rows[0];

    await db.query('COMMIT');
    return { company, branch, adminUser, admin_name };
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  }
};

exports.toggleCompanyStatus = async (companyId, isActive, updatedBy) => {
  await exports.ensureTenantColumns();
  if (typeof isActive !== 'boolean') {
    throw new AppError('is_active (boolean) is required.', 400);
  }
  const res = await db.query(
    `UPDATE companies SET is_active = $1, updated_by = $2, updated_at = CURRENT_TIMESTAMP
     WHERE id = $3 AND deleted_at IS NULL
     RETURNING id, name, company_code, is_active`,
    [isActive, updatedBy, companyId]
  );
  if (res.rowCount === 0) {
    throw new AppError('Company not found.', 404);
  }
  return res.rows[0];
};
