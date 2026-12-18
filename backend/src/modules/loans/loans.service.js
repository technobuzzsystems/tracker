const db = require('../../config/database');
const AppError = require('../../utils/AppError');

// -- Loan Policies --
exports.getPolicies = async (companyId) => {
  const result = await db.query('SELECT * FROM loan_policies WHERE company_id = $1', [companyId]);
  return result.rows;
};

exports.createPolicy = async (companyId, data) => {
  const { interest_type, default_interest_rate, emi_start_rule, emi_calculation, max_installments, allow_early_closure, allow_part_payment, approval_workflow } = data;
  const result = await db.query(
    `INSERT INTO loan_policies (
      company_id, interest_type, default_interest_rate, emi_start_rule, 
      emi_calculation, max_installments, allow_early_closure, allow_part_payment, approval_workflow
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) 
    ON CONFLICT (company_id) DO UPDATE SET
      interest_type = EXCLUDED.interest_type,
      default_interest_rate = EXCLUDED.default_interest_rate,
      emi_start_rule = EXCLUDED.emi_start_rule,
      emi_calculation = EXCLUDED.emi_calculation,
      max_installments = EXCLUDED.max_installments,
      allow_early_closure = EXCLUDED.allow_early_closure,
      allow_part_payment = EXCLUDED.allow_part_payment,
      approval_workflow = EXCLUDED.approval_workflow,
      updated_at = CURRENT_TIMESTAMP
    RETURNING *`,
    [companyId, interest_type, default_interest_rate, emi_start_rule, emi_calculation, max_installments, allow_early_closure, allow_part_payment, approval_workflow]
  );
  return result.rows[0];
};

exports.updatePolicy = async (id, companyId, data) => {
  const { interest_type, default_interest_rate, emi_start_rule, emi_calculation, max_installments, allow_early_closure, allow_part_payment, approval_workflow } = data;
  const result = await db.query(
    `UPDATE loan_policies SET 
      interest_type = COALESCE($1, interest_type),
      default_interest_rate = COALESCE($2, default_interest_rate),
      emi_start_rule = COALESCE($3, emi_start_rule),
      emi_calculation = COALESCE($4, emi_calculation),
      max_installments = COALESCE($5, max_installments),
      allow_early_closure = COALESCE($6, allow_early_closure),
      allow_part_payment = COALESCE($7, allow_part_payment),
      approval_workflow = COALESCE($8, approval_workflow)
    WHERE id = $9 AND company_id = $10
    RETURNING *`,
    [interest_type, default_interest_rate, emi_start_rule, emi_calculation, max_installments, allow_early_closure, allow_part_payment, approval_workflow, id, companyId]
  );
  if (result.rows.length === 0) throw new AppError('Policy not found', 404);
  return result.rows[0];
};

exports.deletePolicy = async (id, companyId) => {
  const result = await db.query('DELETE FROM loan_policies WHERE id = $1 AND company_id = $2', [id, companyId]);
  if (result.rowCount === 0) throw new AppError('Policy not found', 404);
};

// -- Loan Types --
exports.getTypes = async (companyId) => {
  const result = await db.query('SELECT * FROM loan_types WHERE company_id = $1', [companyId]);
  return result.rows;
};

exports.createType = async (companyId, data) => {
  const { name, description, interest_type, interest_rate, max_amount, max_duration } = data;
  const result = await db.query(
    `INSERT INTO loan_types (company_id, name, description, interest_type, interest_rate, max_amount, max_duration) 
     VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
    [companyId, name, description, interest_type, interest_rate, max_amount, max_duration]
  );
  return result.rows[0];
};

exports.updateType = async (id, companyId, data) => {
  const { name, description, interest_type, interest_rate, max_amount, max_duration } = data;
  const result = await db.query(
    `UPDATE loan_types SET 
      name = COALESCE($1, name),
      description = COALESCE($2, description),
      interest_type = COALESCE($3, interest_type),
      interest_rate = COALESCE($4, interest_rate),
      max_amount = COALESCE($5, max_amount),
      max_duration = COALESCE($6, max_duration)
    WHERE id = $7 AND company_id = $8
    RETURNING *`,
    [name, description, interest_type, interest_rate, max_amount, max_duration, id, companyId]
  );
  if (result.rows.length === 0) throw new AppError('Loan type not found', 404);
  return result.rows[0];
};

exports.deleteType = async (id, companyId) => {
  const result = await db.query('DELETE FROM loan_types WHERE id = $1 AND company_id = $2', [id, companyId]);
  if (result.rowCount === 0) throw new AppError('Loan type not found', 404);
};

// -- Loans --
exports.applyLoan = async (companyId, employeeId, data) => {
  const { loan_type_id, principal_amount, interest_rate, interest_type, duration_months, emi_amount, total_repayment, emi_start_date } = data;

  // Verify employee belongs to company
  const empCheck = await db.query(
    'SELECT id FROM employees WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL',
    [employeeId, companyId]
  );
  if (empCheck.rows.length === 0) {
    throw new AppError('Employee not found in your company', 404);
  }

  const remaining_balance = total_repayment;
  
  const result = await db.query(
    `INSERT INTO loans (
      company_id, employee_id, loan_type_id, principal_amount, interest_rate, interest_type, 
      duration_months, emi_amount, total_repayment, remaining_balance, status, approval_stage, emi_start_date
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'PENDING', 'PENDING_COMPANY', $11)
    RETURNING *`,
    [companyId, employeeId, loan_type_id, principal_amount, interest_rate, interest_type, duration_months, emi_amount, total_repayment, remaining_balance, emi_start_date]
  );
  return result.rows[0];
};

exports.getLoans = async (companyId) => {
  const result = await db.query(
    `SELECT l.*, t.name as loan_type_name, e.first_name, e.last_name, e.employee_code 
     FROM loans l
     JOIN loan_types t ON l.loan_type_id = t.id
     JOIN employees e ON l.employee_id = e.id
     WHERE l.company_id = $1
     ORDER BY l.created_at DESC`, 
    [companyId]
  );
  return result.rows;
};

exports.getLoanHistory = async (companyId, employeeId) => {
  const result = await db.query(
    `SELECT l.*, t.name as loan_type_name 
     FROM loans l
     JOIN loan_types t ON l.loan_type_id = t.id
     WHERE l.company_id = $1 AND l.employee_id = $2
     ORDER BY l.created_at DESC`,
    [companyId, employeeId]
  );
  return result.rows;
};

exports.approveLoan = async (id, adminId, companyId) => {
  const result = await db.query(
    `UPDATE loans SET 
      status = 'ACTIVE', 
      approval_stage = 'APPROVED',
      approved_by_company_admin = $1,
      approval_date = CURRENT_DATE
    WHERE id = $2 AND company_id = $3 AND status = 'PENDING'
    RETURNING *`,
    [adminId, id, companyId]
  );
  if (result.rows.length === 0) throw new AppError('Loan not found or already processed', 404);
  return result.rows[0];
};

exports.rejectLoan = async (id, adminId, companyId) => {
  const result = await db.query(
    `UPDATE loans SET 
      status = 'REJECTED',
      approved_by_company_admin = $1
    WHERE id = $2 AND company_id = $3 AND status = 'PENDING'
    RETURNING *`,
    [adminId, id, companyId]
  );
  if (result.rows.length === 0) throw new AppError('Loan not found or already processed', 404);
  return result.rows[0];
};
