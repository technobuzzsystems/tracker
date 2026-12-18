const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const catchAsync = require('../../utils/catchAsync');

exports.getAllComponents = catchAsync(async (req, res, next) => {
  const { company_id, role } = req.user;
  const { type, is_active } = req.query;

  let query = 'SELECT * FROM salary_components WHERE 1=1';
  const params = [];

  if (role !== 'SUPER_ADMIN') {
    params.push(company_id);
    query += ` AND company_id = $${params.length}`;
  }

  if (type) {
    params.push(type);
    query += ` AND type = $${params.length}`;
  }
  
  if (is_active !== undefined) {
    params.push(is_active === 'true' || is_active === true);
    query += ` AND is_active = $${params.length}`;
  }

  query += ' ORDER BY created_at DESC';

  const { rows } = await db.query(query, params);

  res.status(200).json({
    success: true,
    data: rows
  });
});

exports.createComponent = catchAsync(async (req, res, next) => {
  const { company_id, branch_id, id: userId } = req.user;
  const { name, type, is_active = true } = req.body;

  if (!name || !type) {
    return next(new AppError('Name and type are required', 400));
  }

  if (type !== 'earning' && type !== 'deduction' && type !== 'tracking') {
    return next(new AppError('Type must be earning, deduction, or tracking', 400));
  }

  const existing = await db.query(
    `SELECT * FROM salary_components
     WHERE LOWER(name) = LOWER($1)
       AND ($2::uuid IS NULL AND company_id IS NULL OR company_id = $2)
     LIMIT 1`,
    [name.trim(), company_id]
  );

  if (existing.rows.length > 0) {
    const { rows } = await db.query(
      `UPDATE salary_components
       SET name = $1, type = $2, is_active = $3, updated_by = $4, updated_at = CURRENT_TIMESTAMP
       WHERE id = $5
       RETURNING *`,
      [name.trim(), type, is_active, userId, existing.rows[0].id]
    );
    return res.status(200).json({
      success: true,
      data: rows[0]
    });
  }

  const { rows } = await db.query(
    `INSERT INTO salary_components (company_id, branch_id, name, type, is_active, created_by, updated_by)
     VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING *`,
    [company_id, branch_id, name.trim(), type, is_active, userId]
  );

  res.status(201).json({
    success: true,
    data: rows[0]
  });
});

exports.updateComponent = catchAsync(async (req, res, next) => {
  const { company_id, id: userId } = req.user;
  const { id } = req.params;
  const { name, is_active } = req.body;

  let query = 'UPDATE salary_components SET updated_by = $1, updated_at = CURRENT_TIMESTAMP';
  const params = [userId];

  if (name) {
    params.push(name);
    query += `, name = $${params.length}`;
  }

  if (is_active !== undefined) {
    params.push(is_active);
    query += `, is_active = $${params.length}`;
  }

  params.push(id);
  query += ` WHERE id = $${params.length}`;

  if (req.user.role !== 'SUPER_ADMIN') {
    params.push(company_id);
    query += ` AND company_id = $${params.length}`;
  }

  query += ` RETURNING *`;

  const { rows } = await db.query(query, params);

  if (rows.length === 0) {
    return next(new AppError('Component not found', 404));
  }

  res.status(200).json({
    success: true,
    data: rows[0]
  });
});

exports.deleteComponent = catchAsync(async (req, res, next) => {
  const { company_id, role } = req.user;
  const { id } = req.params;

  let query = 'DELETE FROM salary_components WHERE id = $1';
  const params = [id];

  if (role !== 'SUPER_ADMIN') {
    params.push(company_id);
    query += ` AND company_id = $${params.length}`;
  }

  const { rowCount } = await db.query(query, params);

  if (rowCount === 0) {
    return next(new AppError('Component not found', 404));
  }

  res.status(204).json({
    success: true,
    data: null
  });
});
