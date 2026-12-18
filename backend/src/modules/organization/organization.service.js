const db = require('../../config/database');

exports.getRoles = async () => {
  const { rows } = await db.query('SELECT id, name, description FROM roles WHERE deleted_at IS NULL ORDER BY name ASC');
  return rows;
};

exports.getDepartments = async (userCtx) => {
  let where = 'WHERE deleted_at IS NULL';
  const values = [];
  if (userCtx && userCtx.roleName !== 'SUPER_ADMIN' && userCtx.companyId) {
    where += ' AND company_id = $1';
    values.push(userCtx.companyId);
  }
  const { rows } = await db.query(
    `SELECT id, department_code, name, description, company_id, branch_id FROM departments ${where} ORDER BY name ASC`,
    values
  );
  if (rows.length === 0 && values.length > 0) {
    const fallback = await db.query(
      `SELECT id, department_code, name, description, company_id, branch_id FROM departments WHERE deleted_at IS NULL ORDER BY name ASC`
    );
    return fallback.rows;
  }
  return rows;
};

exports.getDesignations = async (userCtx) => {
  let where = 'WHERE deleted_at IS NULL';
  const values = [];
  if (userCtx && userCtx.roleName !== 'SUPER_ADMIN' && userCtx.companyId) {
    where += ' AND company_id = $1';
    values.push(userCtx.companyId);
  }
  const { rows } = await db.query(
    `SELECT id, department_id, designation_code, title, level, company_id, branch_id FROM designations ${where} ORDER BY title ASC`,
    values
  );
  if (rows.length === 0 && values.length > 0) {
    const fallback = await db.query(
      `SELECT id, department_id, designation_code, title, level, company_id, branch_id FROM designations WHERE deleted_at IS NULL ORDER BY title ASC`
    );
    return fallback.rows;
  }
  return rows;
};
