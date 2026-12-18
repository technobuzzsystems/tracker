const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const auditService = require('../audit/audit.service');

exports.getCategories = async (companyId, branchId) => {
  let query = 'SELECT * FROM expense_categories WHERE is_active = true';
  const values = [];
  let paramCount = 1;

  if (companyId) {
    query += ` AND company_id = $${paramCount++}`;
    values.push(companyId);
  }
  if (branchId) {
    query += ` AND branch_id = $${paramCount++}`;
    values.push(branchId);
  }

  const result = await db.query(query, values);
  return result.rows;
};

exports.getPolicies = async (companyId, branchId) => {
  let query = 'SELECT * FROM expense_policies WHERE 1=1';
  const values = [];
  let paramCount = 1;

  if (companyId) {
    query += ` AND company_id = $${paramCount++}`;
    values.push(companyId);
  }
  if (branchId) {
    query += ` AND branch_id = $${paramCount++}`;
    values.push(branchId);
  }

  const result = await db.query(query, values);
  return result.rows;
};

exports.createCategory = async (data, userCtx) => {
  const { name, description } = data;
  const { company_id, branch_id } = userCtx;

  const result = await db.query(
    'INSERT INTO expense_categories (name, description, company_id, branch_id) VALUES ($1, $2, $3, $4) RETURNING *',
    [name, description, company_id, branch_id]
  );
  return result.rows[0];
};

exports.updateCategory = async (id, data, userCtx) => {
  const { name, description, is_active } = data;
  
  const result = await db.query(
    'UPDATE expense_categories SET name = $1, description = $2, is_active = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4 RETURNING *',
    [name, description, is_active, id]
  );
  if (result.rows.length === 0) throw new AppError('Category not found', 404);
  return result.rows[0];
};

exports.deleteCategory = async (id, userCtx) => {
  const result = await db.query('DELETE FROM expense_categories WHERE id = $1 RETURNING *', [id]);
  if (result.rows.length === 0) throw new AppError('Category not found', 404);
};

exports.getClaimsByEmployee = async (employeeId) => {
    const result = await db.query(
      `SELECT ec.*, c.name as category_name,
      (SELECT json_agg(json_build_object('id', d.id, 'file_name', d.file_name, 'file_path', d.file_path)) 
       FROM expense_documents d WHERE d.claim_id = ec.id) as documents
       FROM expense_claims ec
       LEFT JOIN expense_categories c ON ec.category_id = c.id
       WHERE ec.employee_id = $1
       ORDER BY ec.created_at DESC`,
      [employeeId]
    );
    return result.rows;
  };

exports.createClaim = async (employeeId, userCtx, claimData, file) => {
  const { category_id, expense_date, amount_claimed, description, isDraft } = claimData;
  const status = isDraft === 'true' || isDraft === true ? 'Draft' : 'Submitted';
  const submittedDate = status === 'Submitted' ? new Date() : null;

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    // Get employee details for company/branch
    const empRes = await client.query('SELECT e.company_id, e.branch_id, u.role_id FROM employees e JOIN users u ON e.user_id = u.id WHERE e.id = $1', [employeeId]);
    if (empRes.rows.length === 0) throw new AppError('Employee not found', 404);
    const { company_id, branch_id, role_id } = empRes.rows[0];

    // Check policy limits if submitting
    if (status === 'Submitted') {
      const policyRes = await client.query(
        'SELECT max_limit FROM expense_policies WHERE category_id = $1 AND role_id = $2',
        [category_id, role_id]
      );
      if (policyRes.rows.length > 0) {
        const limit = parseFloat(policyRes.rows[0].max_limit);
        if (parseFloat(amount_claimed) > limit) {
          throw new AppError(`Amount exceeds policy limit of ${limit}`, 400);
        }
      }
      
      // Check for duplicates
      const duplicateRes = await client.query(
        'SELECT id FROM expense_claims WHERE employee_id = $1 AND category_id = $2 AND expense_date = $3 AND amount_claimed = $4 AND status != \'Rejected\'',
        [employeeId, category_id, expense_date, amount_claimed]
      );
      if (duplicateRes.rows.length > 0) {
        throw new AppError('Duplicate claim detected', 400);
      }
    }

    const claimRes = await client.query(
      `INSERT INTO expense_claims (employee_id, company_id, branch_id, category_id, expense_date, amount_claimed, description, status, submitted_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [employeeId, company_id, branch_id, category_id, expense_date, amount_claimed, description, status, submittedDate]
    );
    const claim = claimRes.rows[0];

    // Save document if provided
    if (file) {
      await client.query(
        `INSERT INTO expense_documents (claim_id, file_name, file_type, file_path)
         VALUES ($1, $2, $3, $4)`,
        [claim.id, file.originalname, file.mimetype, file.path]
      );
    } else if (status === 'Submitted') {
      // Typically need a bill to submit
      throw new AppError('Bill/Receipt document is required to submit a claim', 400);
    }

    await auditService.logEvent(userCtx, 'Reimbursement', 'Submit Claim', claim.id, null, claim, 'Success');

    await client.query('COMMIT');
    return claim;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

exports.getClaimById = async (id) => {
  const claimRes = await db.query(
    `SELECT ec.*, c.name as category_name
     FROM expense_claims ec
     LEFT JOIN expense_categories c ON ec.category_id = c.id
     WHERE ec.id = $1`,
    [id]
  );
  if (claimRes.rows.length === 0) throw new AppError('Claim not found', 404);
  const claim = claimRes.rows[0];

  const docsRes = await db.query('SELECT * FROM expense_documents WHERE claim_id = $1', [id]);
  claim.documents = docsRes.rows;

  const appRes = await db.query(
    `SELECT ea.*, u.first_name, u.last_name
     FROM expense_approvals ea
     LEFT JOIN users u ON ea.approver_id = u.id
     WHERE ea.claim_id = $1 ORDER BY ea.approval_date ASC`,
    [id]
  );
  claim.approvals = appRes.rows;

  return claim;
};

exports.updateDraftClaim = async (id, employeeId, claimData) => {
  const { categoryId, expenseDate, amountClaimed, description, isDraft } = claimData;
  const status = isDraft === 'true' || isDraft === true ? 'Draft' : 'Submitted';
  const submittedDate = status === 'Submitted' ? new Date() : null;

  const result = await db.query(
    `UPDATE expense_claims
     SET category_id = COALESCE($1, category_id),
         expense_date = COALESCE($2, expense_date),
         amount_claimed = COALESCE($3, amount_claimed),
         description = COALESCE($4, description),
         status = $5,
         submitted_date = COALESCE($6, submitted_date),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $7 AND employee_id = $8 AND status = 'Draft'
     RETURNING *`,
    [categoryId, expenseDate, amountClaimed, description, status, submittedDate, id, employeeId]
  );

  if (result.rows.length === 0) {
    throw new AppError('Claim not found or not in Draft state', 404);
  }
  return result.rows[0];
};

exports.getPendingClaimsForApprover = async (companyId, branchId, role) => {
  let statusCondition = '';
  if (role === 'Branch Admin') {
    // Branch Admin only sees Submitted and maybe ones they rejected/approved (so let's give them all for their branch)
    statusCondition = "status IN ('Submitted', 'Under Review', 'Approved', 'Partially Approved', 'Paid', 'Rejected')";
  } else {
    // Default for Company Admin, Finance, Admin, Super Admin, etc.
    statusCondition = "status IN ('Submitted', 'Under Review', 'Approved', 'Partially Approved', 'Paid', 'Rejected')";
  }

  let query = `
    SELECT ec.*, e.employee_code, u.first_name, u.last_name, c.name as category_name,
    (SELECT json_agg(json_build_object('id', d.id, 'file_name', d.file_name, 'file_path', d.file_path)) 
     FROM expense_documents d WHERE d.claim_id = ec.id) as documents
    FROM expense_claims ec
    JOIN employees e ON ec.employee_id = e.id
    JOIN users u ON e.user_id = u.id
    LEFT JOIN expense_categories c ON ec.category_id = c.id
    WHERE ec.${statusCondition}
  `;
  const values = [];
  let paramCount = 1;

  if (companyId && role !== 'SUPER_ADMIN') {
    query += ` AND ec.company_id = $${paramCount++}`;
    values.push(companyId);
  }
  if ((role === 'BRANCH_ADMIN' || role === 'Branch Admin') && branchId) {
    query += ` AND ec.branch_id = $${paramCount++}`;
    values.push(branchId);
  }

  query += ` ORDER BY ec.submitted_date ASC`;

  const result = await db.query(query, values);
  return result.rows;
};

exports.processApproval = async (claimId, approverId, role, decisionStatus, approvedAmount, remarks) => {
  // decisionStatus: Approved, Partially Approved, Rejected
  
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');

    const claimRes = await client.query('SELECT * FROM expense_claims WHERE id = $1', [claimId]);
    if (claimRes.rows.length === 0) throw new AppError('Claim not found', 404);
    const claim = claimRes.rows[0];

    let nextStatus = '';
    let step = '';

    const normalizedRole = role.toUpperCase().replace(/ /g, '_');

    if (normalizedRole === 'BRANCH_ADMIN') {
      if (claim.status !== 'Submitted') throw new AppError('Claim not in Submitted state', 400);
      step = 'Branch Admin';
      if (decisionStatus === 'Rejected') nextStatus = 'Rejected';
      else if (decisionStatus === 'Approved') nextStatus = 'Under Review';
      else throw new AppError('Branch Admin can only Approve or Reject', 400);
      
      approvedAmount = claim.amount_claimed; // Branch admin doesn't change amount normally
    } else if (['COMPANY_ADMIN', 'FINANCE', 'ADMIN', 'SUPER_ADMIN'].includes(normalizedRole)) {
      if (claim.status !== 'Under Review' && claim.status !== 'Submitted') throw new AppError('Claim not in valid state', 400);
      step = 'Finance';
      if (decisionStatus === 'Rejected') nextStatus = 'Rejected';
      else if (decisionStatus === 'Approved') nextStatus = 'Approved';
      else if (decisionStatus === 'Partially Approved') nextStatus = 'Partially Approved';
      else throw new AppError('Invalid approval status', 400);
      
      if (decisionStatus === 'Approved') approvedAmount = claim.amount_claimed;
      if (decisionStatus === 'Partially Approved' && !approvedAmount) {
         throw new AppError('Approved amount required for partial approval', 400);
      }
    } else {
      throw new AppError('Unauthorized role', 403);
    }

    // Insert approval record
    const approvalRes = await client.query(
      `INSERT INTO expense_approvals (claim_id, approver_id, step, status, approved_amount, remarks)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
      [claimId, approverId, step, decisionStatus, approvedAmount, remarks]
    );

    // Update claim status
    await client.query(
      `UPDATE expense_claims SET status = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [nextStatus, claimId]
    );

    await auditService.logEvent(approverId, 'Reimbursement', 'Process Approval', claimId, null, { step, decisionStatus }, 'Success');

    await client.query('COMMIT');
    return approvalRes.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
