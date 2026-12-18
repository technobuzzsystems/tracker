const db = require('../../config/database');
const AppError = require('../../utils/AppError');

/**
 * Prefer company-specific policy when company_id column exists;
 * otherwise fall back to latest global policy.
 */
exports.getCurrentPolicy = async (companyId = null) => {
  const defaults = {
    standard_hours_per_day: 8.0,
    grace_period_minutes: 15,
    half_day_threshold_hours: 4.0,
    shift_start_time: '09:00:00',
    shift_end_time: '18:00:00',
    ot_rate_multiplier: 1.5,
    weekly_off_days: [0, 6],
    early_exit_grace_minutes: 0,
    overtime_threshold_minutes: 0,
    absent_threshold_hours: 0.0,
    max_paid_leaves: 0,
    salary_calculation_method: 'working_days',
    custom_divisor: null,
    holiday_work_compensation: 'OT',
    comp_off_validity_days: 30
  };

  try {
    if (companyId) {
      const { rows } = await db.query(
        `SELECT * FROM attendance_policy_settings
         WHERE company_id = $1
         ORDER BY created_at DESC
         LIMIT 1`,
        [companyId]
      );
      if (rows.length > 0) return rows[0];
    }
  } catch (err) {
    // company_id column may not exist yet — ignore and use global
    if (err.code !== '42703') throw err;
  }

  const { rows } = await db.query(`
    SELECT * FROM attendance_policy_settings
    ORDER BY created_at DESC
    LIMIT 1
  `);

  return rows[0] || defaults;
};

exports.updatePolicy = async (policyData, userId, companyId = null) => {
  const {
    standard_hours_per_day,
    grace_period_minutes,
    half_day_threshold_hours,
    shift_start_time,
    shift_end_time,
    ot_rate_multiplier,
    weekly_off_days,
    early_exit_grace_minutes,
    overtime_threshold_minutes,
    absent_threshold_hours,
    max_paid_leaves,
    salary_calculation_method,
    custom_divisor,
    holiday_work_compensation,
    comp_off_validity_days
  } = policyData;

  const baseValues = [
    standard_hours_per_day,
    grace_period_minutes,
    half_day_threshold_hours,
    shift_start_time,
    shift_end_time,
    ot_rate_multiplier,
    JSON.stringify(weekly_off_days || [0, 6]),
    early_exit_grace_minutes || 0,
    overtime_threshold_minutes || 0,
    absent_threshold_hours || 0.0,
    max_paid_leaves || 0,
    salary_calculation_method || 'working_days',
    custom_divisor || null,
    holiday_work_compensation || 'OT',
    comp_off_validity_days || 30,
    userId
  ];

  try {
    if (companyId) {
      const { rows } = await db.query(`
        INSERT INTO attendance_policy_settings (
          standard_hours_per_day, grace_period_minutes, half_day_threshold_hours,
          shift_start_time, shift_end_time, ot_rate_multiplier,
          weekly_off_days, early_exit_grace_minutes, overtime_threshold_minutes, absent_threshold_hours,
          max_paid_leaves, salary_calculation_method, custom_divisor,
          holiday_work_compensation, comp_off_validity_days,
          created_by, updated_by, company_id
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $16, $17)
        RETURNING *
      `, [...baseValues, companyId]);
      return rows[0];
    }
  } catch (err) {
    if (err.code !== '42703') throw err;
  }

  const { rows } = await db.query(`
    INSERT INTO attendance_policy_settings (
      standard_hours_per_day, grace_period_minutes, half_day_threshold_hours,
      shift_start_time, shift_end_time, ot_rate_multiplier,
      weekly_off_days, early_exit_grace_minutes, overtime_threshold_minutes, absent_threshold_hours,
      max_paid_leaves, salary_calculation_method, custom_divisor,
      holiday_work_compensation, comp_off_validity_days,
      created_by, updated_by
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $16)
    RETURNING *
  `, baseValues);

  return rows[0];
};
