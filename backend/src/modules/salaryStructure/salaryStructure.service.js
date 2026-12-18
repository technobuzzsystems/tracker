const db = require('../../config/database');
const AppError = require('../../utils/AppError');

/**
 * Verify that an employee exists and is not soft-deleted.
 * Throws AppError 404 if not found.
 */
const requireEmployee = async (employeeId) => {
  const { rows } = await db.query(
    'SELECT id FROM employees WHERE id = $1 AND deleted_at IS NULL',
    [employeeId]
  );
  if (rows.length === 0) {
    throw new AppError('Employee not found', 404);
  }
};

/**
 * Assign a salary structure to an employee.
 * Throws 409 if a structure already exists.
 */
exports.assignSalaryStructure = async (employeeId, data, createdBy) => {
  await requireEmployee(employeeId);

  const { basic, hra = 0, allowances = 0, medicalAllowance = 0, travelAllowance = 0, earnings = {}, deductions = {} } = data;

  // Check if structure already exists; if so, update it instead of throwing 409
  const existing = await db.query(
    'SELECT id FROM salary_structures WHERE employee_id = $1',
    [employeeId]
  );
  if (existing.rows.length > 0) {
    return await exports.updateSalaryStructure(employeeId, data, createdBy);
  }

  const query = `
    INSERT INTO salary_structures
      (employee_id, basic, hra, allowances, medical_allowance, travel_allowance, earnings, deductions, created_by, updated_by)
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9)
    ON CONFLICT (employee_id) DO UPDATE SET
      basic = EXCLUDED.basic,
      hra = EXCLUDED.hra,
      allowances = EXCLUDED.allowances,
      medical_allowance = EXCLUDED.medical_allowance,
      travel_allowance = EXCLUDED.travel_allowance,
      earnings = EXCLUDED.earnings,
      deductions = EXCLUDED.deductions,
      updated_by = EXCLUDED.updated_by,
      updated_at = CURRENT_TIMESTAMP
    RETURNING
      id, employee_id,
      basic, hra, allowances, medical_allowance AS "medicalAllowance", travel_allowance AS "travelAllowance",
      earnings, deductions,
      (basic + hra + allowances + medical_allowance + travel_allowance) AS fixed_gross,
      created_by, updated_by, created_at, updated_at
  `;

  const { rows } = await db.query(query, [
    employeeId, basic, hra, allowances, medicalAllowance, travelAllowance, 
    JSON.stringify(earnings), JSON.stringify(deductions), createdBy,
  ]);
  return rows[0];
};

/**
 * Retrieve the salary structure for an employee.
 * Throws 404 if not found.
 */
exports.getSalaryStructure = async (employeeId) => {
  await requireEmployee(employeeId);

  const { rows } = await db.query(
    `SELECT
       ss.id, ss.employee_id,
       ss.basic, ss.hra, ss.allowances, ss.medical_allowance AS "medicalAllowance", ss.travel_allowance AS "travelAllowance",
       ss.earnings, ss.deductions,
       (ss.basic + ss.hra + ss.allowances + ss.medical_allowance + ss.travel_allowance) AS fixed_gross,
       ss.created_by, ss.updated_by, ss.created_at, ss.updated_at,
       e.first_name, e.last_name, e.employee_code
     FROM salary_structures ss
     JOIN employees e ON ss.employee_id = e.id
     WHERE ss.employee_id = $1`,
    [employeeId]
  );

  if (rows.length === 0) {
    throw new AppError(
      'No salary structure found for this employee.',
      404
    );
  }

  return rows[0];
};

/**
 * Update the salary structure for an employee.
 * Upserts if no structure exists yet.
 */
exports.updateSalaryStructure = async (employeeId, data, updatedBy) => {
  await requireEmployee(employeeId);

  // Fetch existing record
  const existing = await db.query(
    'SELECT id, basic, hra, allowances, medical_allowance, travel_allowance, earnings, deductions FROM salary_structures WHERE employee_id = $1',
    [employeeId]
  );
  if (existing.rows.length === 0) {
    return await exports.assignSalaryStructure(employeeId, { basic: data.basic || 0, ...data }, updatedBy);
  }

  const current = existing.rows[0];

  // Merge provided fields with existing values
  const newBasic      = data.basic      !== undefined ? data.basic      : current.basic;
  const newHra        = data.hra        !== undefined ? data.hra        : current.hra;
  const newAllowances = data.allowances !== undefined ? data.allowances : current.allowances;
  const newMedical    = data.medicalAllowance !== undefined ? data.medicalAllowance : current.medical_allowance;
  const newTravel     = data.travelAllowance  !== undefined ? data.travelAllowance  : current.travel_allowance;
  const newEarnings   = data.earnings   !== undefined ? data.earnings   : current.earnings;
  const newDeductions = data.deductions !== undefined ? data.deductions : current.deductions;

  const { rows } = await db.query(
    `UPDATE salary_structures
     SET basic = $1, hra = $2, allowances = $3, medical_allowance = $4, travel_allowance = $5,
         earnings = $6, deductions = $7,
         updated_by = $8, updated_at = CURRENT_TIMESTAMP
     WHERE employee_id = $9
     RETURNING
       id, employee_id,
       basic, hra, allowances, medical_allowance AS "medicalAllowance", travel_allowance AS "travelAllowance",
       earnings, deductions,
       (basic + hra + allowances + medical_allowance + travel_allowance) AS fixed_gross,
       created_by, updated_by, created_at, updated_at`,
    [newBasic, newHra, newAllowances, newMedical, newTravel, JSON.stringify(newEarnings), JSON.stringify(newDeductions), updatedBy, employeeId]
  );

  return rows[0];
};
