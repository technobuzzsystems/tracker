const db = require('../../config/database');
const AppError = require('../../utils/AppError');

exports.getAllLeaveTypes = async (query) => {
  const { page = 1, limit = 100 } = query;
  const offset = (page - 1) * limit;
  const dataQuery = `SELECT * FROM leave_types WHERE deleted_at IS NULL ORDER BY created_at DESC LIMIT $1 OFFSET $2`;
  const values = [limit, offset];
  const { rows } = await db.query(dataQuery, values);
  return rows;
};

exports.getLeaveTypeById = async (id) => {
  const { rows } = await db.query('SELECT * FROM leave_types WHERE id = $1 AND deleted_at IS NULL', [id]);
  if (rows.length === 0) throw new AppError('Leave type not found', 404);
  return rows[0];
};

exports.createLeaveType = async (data, createdBy) => {
  const { leaveCode, leaveName, maxDays, description, status } = data;
  const existing = await db.query(
    'SELECT * FROM leave_types WHERE LOWER(leave_code) = LOWER($1) LIMIT 1',
    [leaveCode.trim()]
  );
  if (existing.rows.length > 0) {
    const { rows } = await db.query(
      `UPDATE leave_types
       SET leave_code = $1, leave_name = $2, max_days = $3, description = $4,
           status = $5, deleted_at = NULL, updated_by = $6, updated_at = CURRENT_TIMESTAMP
       WHERE id = $7
       RETURNING *`,
      [leaveCode.trim(), leaveName, maxDays, description || null, (status || 'Active').toLowerCase(), createdBy, existing.rows[0].id]
    );
    return rows[0];
  }

  const query = `
    INSERT INTO leave_types (leave_code, leave_name, max_days, description, status, created_by, updated_by)
    VALUES ($1,$2,$3,$4,$5,$6,$6)
    RETURNING *
  `;
  const values = [leaveCode.trim(), leaveName, maxDays, description || null, (status || 'Active').toLowerCase(), createdBy];
  const { rows } = await db.query(query, values);
  return rows[0];
};

exports.updateLeaveType = async (id, data, updatedBy) => {
  await this.getLeaveTypeById(id);
  const fields = ['leave_code', 'leave_name', 'max_days', 'description', 'status'];
  const updates = [];
  const values = [];
  let param = 1;
  fields.forEach(f => {
    const camel = f.replace(/_([a-z])/g, g => g[1].toUpperCase());
    if (data[camel] !== undefined) {
      updates.push(`${f} = $${param}`);
      values.push(f === 'status' ? data[camel].toLowerCase() : data[camel]);
      param++;
    }
  });
  if (updates.length > 0) {
    updates.push(`updated_by = $${param}`);
    values.push(updatedBy);
    param++;
    updates.push(`updated_at = CURRENT_TIMESTAMP`);
    const q = `UPDATE leave_types SET ${updates.join(', ')} WHERE id = $${param} RETURNING *`;
    values.push(id);
    try {
      const { rows } = await db.query(q, values);
      return rows[0];
    } catch (error) {
      if (error.code === '23505') {
        throw new AppError('Duplicate value', 409);
      }
      throw error;
    }
  }
  return await this.getLeaveTypeById(id);
};

exports.deleteLeaveType = async (id, updatedBy) => {
  await this.getLeaveTypeById(id);
  const q = `UPDATE leave_types SET deleted_at = CURRENT_TIMESTAMP, updated_by = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`;
  await db.query(q, [updatedBy, id]);
  return { id };
};
