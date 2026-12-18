const db = require('../../config/database');
const AppError = require('../../utils/AppError');

exports.getAllHolidays = async () => {
  const { rows } = await db.query(`
    SELECT * FROM holidays
    WHERE deleted_at IS NULL
    ORDER BY holiday_date ASC
  `);
  return rows;
};

exports.createHoliday = async (holidayData, userId) => {
  const { name, holiday_date, holiday_year, is_recurring } = holidayData;
  const { rows } = await db.query(`
    INSERT INTO holidays (name, holiday_date, holiday_year, is_recurring, created_by, updated_by)
    VALUES ($1, $2, $3, $4, $5, $5)
    RETURNING *
  `, [name, holiday_date, holiday_year, is_recurring || false, userId]);
  return rows[0];
};

exports.updateHoliday = async (id, holidayData, userId) => {
  const { name, holiday_date, holiday_year, is_recurring } = holidayData;
  const { rows } = await db.query(`
    UPDATE holidays
    SET name = $1, holiday_date = $2, holiday_year = $3, is_recurring = $4, updated_by = $5, updated_at = CURRENT_TIMESTAMP
    WHERE id = $6 AND deleted_at IS NULL
    RETURNING *
  `, [name, holiday_date, holiday_year, is_recurring, userId, id]);
  
  if (rows.length === 0) throw new AppError('Holiday not found', 404);
  return rows[0];
};

exports.deleteHoliday = async (id, userId) => {
  const { rows } = await db.query(`
    UPDATE holidays
    SET deleted_at = CURRENT_TIMESTAMP, updated_by = $1
    WHERE id = $2 AND deleted_at IS NULL
    RETURNING *
  `, [userId, id]);
  
  if (rows.length === 0) throw new AppError('Holiday not found', 404);
  return rows[0];
};
