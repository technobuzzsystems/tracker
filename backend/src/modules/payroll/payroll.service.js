const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const auditService = require('../audit/audit.service');
const { isSuperAdmin, isBranchAdmin, normalizeRole } = require('../../utils/roleUtils');

/**
 * Date Helper Functions
 * Returns canonical YYYY-MM-DD strings without timezone sensitivity
 */

/**
 * Get the first day of a month as YYYY-MM-DD
 * @param {number} year - 4-digit year (2000-2099)
 * @param {number} month - month (1-12)
 * @returns {string} YYYY-MM-01
 */
const getPeriodStart = (year, month) => {
  const monthStr = month.toString().padStart(2, '0');
  return `${year}-${monthStr}-01`;
};

/**
 * Get the last day of a month as YYYY-MM-DD
 * Handles leap years correctly
 * @param {number} year - 4-digit year (2000-2099)
 * @param {number} month - month (1-12)
 * @returns {string} YYYY-MM-DD (last day of month)
 */
const getPeriodEnd = (year, month) => {
  const daysInMonth = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  
  // Check for leap year for February
  if (month === 2) {
    const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
    if (isLeapYear) {
      return `${year}-02-29`;
    }
  }
  
  const day = daysInMonth[month - 1];
  const monthStr = month.toString().padStart(2, '0');
  const dayStr = day.toString().padStart(2, '0');
  
  return `${year}-${monthStr}-${dayStr}`;
};

/**
 * Create a new payroll run
 */
exports.createPayrollRun = async (data, createdBy, userCtx) => {
  const { payMonth, payYear } = data;
  
  // Auto-calculate period dates
  const periodStart = getPeriodStart(payYear, payMonth);
  const periodEnd = getPeriodEnd(payYear, payMonth);
  
  let companyId = data.companyId || userCtx?.companyId || null;
  let branchId  = data.branchId  || userCtx?.branchId  || null;

  // 1) Resolve companyId
  if (!companyId) {
    const compRes = await db.query('SELECT id FROM companies WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1');
    if (compRes.rows.length > 0) {
      companyId = compRes.rows[0].id;
    }
  }

  // 2) Validate/resolve branchId for target company
  if (branchId && companyId) {
    const branchCheck = await db.query(
      'SELECT id FROM branches WHERE id = $1 AND company_id = $2 AND deleted_at IS NULL',
      [branchId, companyId]
    );
    if (branchCheck.rows.length === 0) {
      const primaryBranch = await db.query('SELECT id FROM branches WHERE company_id = $1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1', [companyId]);
      branchId = primaryBranch.rows[0]?.id || null;
    }
  } else if (!branchId && companyId) {
    const primaryBranch = await db.query('SELECT id FROM branches WHERE company_id = $1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1', [companyId]);
    branchId = primaryBranch.rows[0]?.id || null;
  }

  // Service-level duplicate check: if a run already exists for this period/company, reset it to draft and clear old payslips so it can be re-run cleanly
  const existingCheck = await db.query(
    'SELECT * FROM payroll_runs WHERE pay_year = $1 AND pay_month = $2 AND deleted_at IS NULL' + (companyId ? ' AND (company_id = $3 OR company_id IS NULL)' : ''),
    companyId ? [payYear, payMonth, companyId] : [payYear, payMonth]
  );
  
  if (existingCheck.rows.length > 0) {
    const existingRun = existingCheck.rows[0];
    await db.query(
      'UPDATE payslips SET deleted_at = CURRENT_TIMESTAMP WHERE payroll_run_id = $1 AND deleted_at IS NULL',
      [existingRun.id]
    );
    const { rows: resetRows } = await db.query(
      `UPDATE payroll_runs
       SET period_start = $1,
           period_end = $2,
           status = 'draft',
           total_employees = 0,
           total_gross = 0,
           total_deductions = 0,
           total_net = 0,
           processed_at = NULL,
           finalized_at = NULL,
           company_id = COALESCE($3, company_id),
           branch_id = COALESCE($4, branch_id),
           updated_by = $5,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $6
       RETURNING
         id, pay_month, pay_year,
         period_start::text AS period_start,
         period_end::text AS period_end,
         status, total_employees, total_gross, total_deductions, total_net,
         processed_at, finalized_at, created_by, updated_by, created_at, updated_at, deleted_at,
         company_id, branch_id`,
      [periodStart, periodEnd, companyId, branchId, createdBy, existingRun.id]
    );
    return resetRows[0];
  }
  
  const query = `
    INSERT INTO payroll_runs (
      pay_month, pay_year, period_start, period_end, status,
      created_by, updated_by, company_id, branch_id
    )
    VALUES ($1, $2, $3, $4, 'draft', $5, $5, $6, $7)
    RETURNING 
      id, pay_month, pay_year, 
      period_start::text AS period_start, 
      period_end::text AS period_end,
      status, total_employees, total_gross, total_deductions, total_net,
      processed_at, finalized_at, created_by, updated_by, created_at, updated_at, deleted_at,
      company_id, branch_id
  `;
  
  const values = [payMonth, payYear, periodStart, periodEnd, createdBy, companyId, branchId];
  
  try {
    const { rows } = await db.query(query, values);
    return rows[0];
  } catch (error) {
    if (error.code === '23514') {
      throw new AppError('Invalid input data: Pay year must be between 2000 and 2099, pay month must be between 1 and 12', 400);
    }
    throw error;
  }
};

/**
 * Get all payroll runs with pagination and filtering
 */
exports.getAllPayrollRuns = async (query, userCtx) => {
  const {
    page = 1,
    limit = 10,
    status,
    payYear,
    payMonth,
    sortBy = 'created_at',
    sortOrder = 'desc'
  } = query;
  
  const offset = (page - 1) * limit;
  const maxLimit = Math.min(limit, 100);
  
  const values = [];
  let paramCount = 1;
  const conditions = ['pr.deleted_at IS NULL'];

  if (userCtx && !isSuperAdmin(userCtx.roleName || userCtx.role)) {
    if (userCtx.companyId) {
      conditions.push(`pr.company_id = $${paramCount}`);
      values.push(userCtx.companyId);
      paramCount++;
    }
    if (isBranchAdmin(userCtx.roleName || userCtx.role) && userCtx.branchId) {
      conditions.push(`pr.branch_id = $${paramCount}`);
      values.push(userCtx.branchId);
      paramCount++;
    }
  } else if (query.companyId) {
    conditions.push(`pr.company_id = $${paramCount}`);
    values.push(query.companyId);
    paramCount++;
  }
  
  // Filters
  if (status) {
    conditions.push(`pr.status = $${paramCount}`);
    values.push(status);
    paramCount++;
  }
  
  if (payYear) {
    conditions.push(`pr.pay_year = $${paramCount}`);
    values.push(payYear);
    paramCount++;
  }
  
  if (payMonth) {
    conditions.push(`pr.pay_month = $${paramCount}`);
    values.push(payMonth);
    paramCount++;
  }
  
  const whereClause = 'WHERE ' + conditions.join(' AND ');
  
  // Sorting whitelist with safe fallback
  const allowedSortColumns = {
    created_at: 'pr.created_at',
    updated_at: 'pr.updated_at',
    pay_year: 'pr.pay_year',
    pay_month: 'pr.pay_month',
    period_start: 'pr.period_start',
    period_end: 'pr.period_end',
    status: 'pr.status',
    total_employees: 'pr.total_employees',
    total_gross: 'pr.total_gross',
    total_net: 'pr.total_net'
  };
  
  const orderByColumn = allowedSortColumns[sortBy] || 'pr.created_at';
  const orderDirection = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
  
  // Queries
  const countQuery = `
    SELECT COUNT(*) as total 
    FROM payroll_runs pr
    ${whereClause}
  `;
  
  const dataQuery = `
    SELECT 
      pr.id, pr.pay_month, pr.pay_year, pr.period_start::text AS period_start, 
      pr.period_end::text AS period_end, pr.status, pr.total_employees, 
      pr.total_gross, pr.total_deductions, pr.total_net, 
      pr.processed_at, pr.finalized_at,
      pr.created_by, pr.updated_by, pr.created_at, pr.updated_at, pr.deleted_at,
      u.email as created_by_email,
      u2.email as updated_by_email
    FROM payroll_runs pr
    LEFT JOIN users u ON pr.created_by = u.id
    LEFT JOIN users u2 ON pr.updated_by = u2.id
    ${whereClause}
    ORDER BY ${orderByColumn} ${orderDirection}
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;
  
  values.push(maxLimit, offset);
  
  const [countResult, dataResult] = await Promise.all([
    db.query(countQuery, values.slice(0, paramCount - 1)),
    db.query(dataQuery, values)
  ]);
  
  const total = parseInt(countResult.rows[0].total, 10);
  const totalPages = Math.ceil(total / maxLimit);
  
  return {
    payroll_runs: dataResult.rows,
    pagination: {
      page: parseInt(page, 10),
      limit: maxLimit,
      total,
      totalPages
    }
  };
};

/**
 * Get a single payroll run by ID
 */
exports.getPayrollRunById = async (id, userCtx) => {
  // Basic UUID format validation to prevent PostgreSQL errors
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    throw new AppError('Payroll run not found', 404);
  }

  const values = [id];
  const conditions = ['pr.id = $1', 'pr.deleted_at IS NULL'];

  if (userCtx && !isSuperAdmin(userCtx.roleName || userCtx.role)) {
    if (userCtx.companyId) {
      values.push(userCtx.companyId);
      conditions.push(`pr.company_id = $${values.length}`);
    }
    if (isBranchAdmin(userCtx.roleName || userCtx.role) && userCtx.branchId) {
      values.push(userCtx.branchId);
      conditions.push(`pr.branch_id = $${values.length}`);
    }
  }

  const query = `
    SELECT 
      pr.id, pr.pay_month, pr.pay_year, pr.period_start::text AS period_start, 
      pr.period_end::text AS period_end, pr.status, pr.total_employees, 
      pr.total_gross, pr.total_deductions, pr.total_net, 
      pr.processed_at, pr.finalized_at,
      pr.created_by, pr.updated_by, pr.created_at, pr.updated_at, pr.deleted_at,
      pr.company_id, pr.branch_id,
      u.email as created_by_email,
      u2.email as updated_by_email
    FROM payroll_runs pr
    LEFT JOIN users u ON pr.created_by = u.id
    LEFT JOIN users u2 ON pr.updated_by = u2.id
    WHERE ${conditions.join(' AND ')}
  `;

  const { rows } = await db.query(query, values);

  if (rows.length === 0) {
    throw new AppError('Payroll run not found', 404);
  }

  return rows[0];
};

/**
 * Update a payroll run (only draft status, only payMonth/payYear)
 */
exports.updatePayrollRun = async (id, data, updatedBy, userCtx) => {
  const existing = await exports.getPayrollRunById(id, userCtx);

  // Only draft runs may be modified
  if (existing.status !== 'draft') {
    throw new AppError('Only draft payroll runs may be modified', 400);
  }
  
  const { payMonth, payYear, periodStart, periodEnd } = data;
  
  // Reject client-provided period dates
  if (periodStart || periodEnd) {
    throw new AppError('periodStart and periodEnd are auto-calculated from payMonth/payYear and cannot be provided', 400);
  }
  
  // At least one of payMonth or payYear must be provided
  if (!payMonth && !payYear) {
    throw new AppError('At least one of payMonth or payYear must be provided', 400);
  }
  
  // Resolve final payMonth/payYear
  const finalPayMonth = payMonth || existing.pay_month;
  const finalPayYear = payYear || existing.pay_year;
  
  // Auto-calculate new period dates
  const newPeriodStart = getPeriodStart(finalPayYear, finalPayMonth);
  const newPeriodEnd = getPeriodEnd(finalPayYear, finalPayMonth);
  
  // Service-level duplicate check (if period changed)
  if (finalPayMonth !== existing.pay_month || finalPayYear !== existing.pay_year) {
    const existingCheck = await db.query(
      'SELECT id FROM payroll_runs WHERE pay_year = $1 AND pay_month = $2 AND deleted_at IS NULL AND id != $3',
      [finalPayYear, finalPayMonth, id]
    );
    
    if (existingCheck.rows.length > 0) {
      throw new AppError('Payroll run already exists for this period', 409);
    }
  }
  
  const query = `
    UPDATE payroll_runs
    SET 
      pay_month = $1,
      pay_year = $2,
      period_start = $3,
      period_end = $4,
      updated_by = $5,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $6 AND deleted_at IS NULL
    RETURNING 
      id, pay_month, pay_year, 
      period_start::text AS period_start, 
      period_end::text AS period_end,
      status, total_employees, total_gross, total_deductions, total_net,
      processed_at, finalized_at, created_by, updated_by, created_at, updated_at, deleted_at
  `;
  
  const values = [finalPayMonth, finalPayYear, newPeriodStart, newPeriodEnd, updatedBy, id];
  
  try {
    const { rows } = await db.query(query, values);
    return rows[0];
  } catch (error) {
    if (error.code === '23505') {
      throw new AppError('Payroll run already exists for this period', 409);
    }
    if (error.code === '23514') {
      throw new AppError('Invalid input data: Pay year must be between 2000 and 2099, pay month must be between 1 and 12', 400);
    }
    throw error;
  }
};

/**
 * Soft delete a payroll run (only draft status)
 */
exports.deletePayrollRun = async (id, updatedBy, userCtx) => {
  const existing = await exports.getPayrollRunById(id, userCtx);
  
  // Only draft or processed runs may be deleted
  if (existing.status !== 'draft' && existing.status !== 'processed') {
    throw new AppError('Only draft or processed payroll runs may be deleted.', 400);
  }
  
  const query = `
    UPDATE payroll_runs
    SET 
      deleted_at = CURRENT_TIMESTAMP,
      updated_by = $1,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = $2 AND deleted_at IS NULL
  `;
  
  const { rowCount } = await db.query(query, [updatedBy, id]);
  
  if (rowCount === 0) {
    throw new AppError('Payroll run not found', 404);
  }
  
  // Soft-delete associated payslips
  const payslipQuery = `
    UPDATE payslips
    SET deleted_at = CURRENT_TIMESTAMP
    WHERE payroll_run_id = $1 AND deleted_at IS NULL
  `;
  await db.query(payslipQuery, [id]);
  
  return { id };
};

/**
 * Finalize a payroll run (only processed status)
 */
exports.finalizePayrollRun = async (id, updatedBy, req, userCtx) => {
  await require('../fieldOperations/integrity').ensure();
  const existing = await exports.getPayrollRunById(id, userCtx);
  
  if (existing.status !== 'processed') {
    throw new AppError('Only processed payroll runs can be finalized', 400);
  }
  
  const client = await db.pool.connect();
  
  try {
    await client.query('BEGIN');
    
    // Fetch payslips for this run
    const { rows: payslips } = await client.query(
      `SELECT id,employee_id, deductions_snapshot, earnings_snapshot, generated_at FROM payslips WHERE payroll_run_id = $1 AND deleted_at IS NULL`,
      [id]
    );

    if(!payslips.length) throw new AppError('No payslips to finalize.',409);
    const {rows:[period]}=await client.query('SELECT pay_month,pay_year,company_id,status FROM payroll_runs WHERE id=$1 FOR UPDATE',[id]);
    if(period.status!=='processed') throw new AppError('Payroll status changed.',409);
    await client.query(`SELECT a.id FROM attendance a JOIN payslips p ON a.employee_id=p.employee_id
      WHERE p.payroll_run_id=$1 AND p.deleted_at IS NULL AND a.date>=make_date($2,$3,1)
      AND a.date<make_date($2,$3,1)+interval '1 month' FOR SHARE OF a`,[id,period.pay_year,period.pay_month]);
    const {summary}=await require('../attendance/attendance_monthly_summary.service').getRawAttendanceData(
      period.pay_month,period.pay_year,payslips.map(p=>({id:p.employee_id})),period.company_id);
    if(summary.length!==payslips.length || summary.some(row=>row.attendance_status!=='Verified'))
      throw new AppError('Resolve missing or unverified attendance before finalizing payroll.',409);
    const stale=await client.query(`SELECT 1 FROM attendance a JOIN payslips p ON a.employee_id=p.employee_id
      WHERE p.payroll_run_id=$1 AND p.deleted_at IS NULL AND a.date>=make_date($2,$3,1)
      AND a.date<make_date($2,$3,1)+interval '1 month' AND a.updated_at>p.generated_at LIMIT 1`,[id,period.pay_year,period.pay_month]);
    if(stale.rowCount) throw new AppError('Attendance changed. Reprocess payroll before finalization.',409);

    // Process loan repayments
    for (const payslip of payslips) {
      if (!payslip.deductions_snapshot) continue;
      let snapshot = payslip.deductions_snapshot;
      if (typeof snapshot === 'string') {
        snapshot = JSON.parse(snapshot);
      }
      
      if (snapshot.appliedLoans && snapshot.appliedLoans.length > 0) {
        for (const loanApp of snapshot.appliedLoans) {
          const { loanId, amount } = loanApp;
          // Insert repayment
          await client.query(
            `INSERT INTO loan_repayments (loan_id, payslip_id, repayment_date, amount, repayment_type)
             VALUES ($1, $2, CURRENT_DATE, $3, 'PAYROLL')`,
            [loanId, payslip.id, amount]
          );
          
          // Update loan balance
          const { rows: loanRows } = await client.query(
            `UPDATE loans SET remaining_balance = remaining_balance - $1 WHERE id = $2 RETURNING remaining_balance`,
            [amount, loanId]
          );
          
          if (loanRows[0] && Number(loanRows[0].remaining_balance) <= 0) {
            await client.query(
              `UPDATE loans SET status = 'CLOSED', updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
              [loanId]
            );
          }
        }
      }

      // Process reimbursements
      if (!payslip.earnings_snapshot) continue;
      let eSnapshot = payslip.earnings_snapshot;
      if (typeof eSnapshot === 'string') {
        eSnapshot = JSON.parse(eSnapshot);
      }
      
      if (eSnapshot.appliedReimbursements && eSnapshot.appliedReimbursements.length > 0) {
        for (const reimb of eSnapshot.appliedReimbursements) {
          await client.query(
            `UPDATE expense_claims SET status = 'Paid', updated_at = CURRENT_TIMESTAMP WHERE id = $1`,
            [reimb.id]
          );
        }
      }
    }

    const query = `
      UPDATE payroll_runs
      SET 
        status = 'finalized',
        finalized_at = CURRENT_TIMESTAMP,
        updated_by = $1,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $2 AND deleted_at IS NULL
      RETURNING *
    `;
    
    const { rows } = await client.query(query, [updatedBy, id]);
    
    // Automatically share all payslips to ESS when run is finalized
    await client.query(
      `UPDATE payslips 
       SET is_shared = true, 
           shared_at = CURRENT_TIMESTAMP
       WHERE payroll_run_id = $1 AND deleted_at IS NULL`,
      [id]
    );
    
    // Trigger notifications for payslip generation
    try {
      const notificationService = require('../notification/notification.service');
      // Fetch employees for this run
      const { rows: empRows } = await client.query(`
        SELECT p.id as payslip_id, e.user_id, u.role_id, r.name as role_name, u.company_id
        FROM payslips p
        JOIN employees e ON p.employee_id = e.id
        JOIN users u ON e.user_id = u.id
        JOIN roles r ON u.role_id = r.id
        WHERE p.payroll_run_id = $1 AND p.deleted_at IS NULL
      `, [id]);
      
      for (const emp of empRows) {
        await notificationService.sendNotification({
          companyId: emp.company_id,
          recipientId: emp.user_id,
          recipientRole: emp.role_name,
          module: 'PAYROLL',
          notificationType: 'PAYSLIP_GENERATED',
          data: { payMonth: existing.pay_month, payYear: existing.pay_year },
          relatedModule: 'payslips',
          relatedModuleId: emp.payslip_id
        });
      }
    } catch (notifyErr) {
      console.error('Failed to send payslip notifications:', notifyErr);
    }
    
    await client.query('COMMIT');

    if (req && req.user) {
      auditService.logEvent(req.user, 'Payroll', 'Finalize Payroll', `PR-${existing.pay_month}-${existing.pay_year}`, existing, rows[0], 'Success', req);
    }

    return rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
};
