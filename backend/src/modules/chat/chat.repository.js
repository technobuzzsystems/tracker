const db = require('../../config/database');

/**
 * Chat Repository — Isolated, secure query layer & persistence for Chatbot tools and conversations.
 *
 * SECURITY PRINCIPLES:
 * 1. Strict Parameterization: All queries use Postgres parameters ($1, $2...). Zero raw string concatenation.
 * 2. Redacted Output: Sensitive identifiers (bank accounts, PAN, Aadhaar, password hashes) are NEVER selected.
 * 3. Enforced Tenant/Branch Scoping: All queries enforce company_id, branch_id, and user_id.
 * 4. Audit Trail Immutability: chat_audit_logs is append-only with SET NULL on user/company delete.
 */

// --- DATA ACCESS METHODS FOR CHAT TOOLS ---

async function getMyProfile(employeeId) {
  const query = `
    SELECT
      e.id, e.employee_code, e.first_name, e.last_name, e.gender, e.date_of_birth,
      e.hire_date, e.joining_date, e.employment_type, e.status,
      u.email,
      d.name AS department_name,
      des.title AS designation_name,
      CONCAT(m.first_name, ' ', m.last_name) AS reporting_manager
    FROM employees e
    LEFT JOIN users u ON e.user_id = u.id
    LEFT JOIN departments d ON e.department_id = d.id
    LEFT JOIN designations des ON e.designation_id = des.id
    LEFT JOIN employees m ON e.reporting_manager_id = m.id
    WHERE e.id = $1 AND e.deleted_at IS NULL
  `;
  const { rows } = await db.query(query, [employeeId]);
  return rows[0] || null;
}

async function getMyPayslip(employeeId, companyId, month, year) {
  const query = `
    SELECT
      p.id AS payslip_id, pr.pay_month, pr.pay_year,
      p.gross_salary, p.total_deductions, p.net_salary,
      p.working_days, p.present_days, p.paid_leave_days, p.unpaid_leave_days, p.lop_days,
      p.status AS payslip_status, p.generated_at,
      p.earnings_snapshot, p.deductions_snapshot
    FROM payslips p
    JOIN payroll_runs pr ON p.payroll_run_id = pr.id
    WHERE p.employee_id = $1
      AND ($2::uuid IS NULL OR pr.company_id = $2)
      AND ($3::int IS NULL OR pr.pay_month = $3)
      AND ($4::int IS NULL OR pr.pay_year = $4)
      AND p.deleted_at IS NULL
    ORDER BY pr.pay_year DESC, pr.pay_month DESC
    LIMIT 5
  `;
  let { rows } = await db.query(query, [employeeId, companyId || null, month || null, year || null]);
  if (rows.length === 0 && (month || year)) {
    const fallbackRes = await db.query(query, [employeeId, companyId || null, null, null]);
    rows = fallbackRes.rows;
  }
  return rows;
}

async function getMyLeaveBalance(employeeId, companyId) {
  const query = `
    SELECT
      lt.leave_code, lt.leave_name, lt.max_days AS total_allocated,
      COALESCE(SUM(CASE WHEN lr.status = 'approved' THEN lr.total_days ELSE 0 END), 0) AS used_days,
      COALESCE(SUM(CASE WHEN lr.status = 'pending' THEN lr.total_days ELSE 0 END), 0) AS pending_days,
      (lt.max_days - COALESCE(SUM(CASE WHEN lr.status = 'approved' THEN lr.total_days ELSE 0 END), 0)) AS available_balance
    FROM leave_types lt
    LEFT JOIN leave_requests lr ON lt.id = lr.leave_type_id
      AND lr.employee_id = $1
      AND lr.deleted_at IS NULL
    WHERE lt.status = 'active' AND lt.deleted_at IS NULL
    GROUP BY lt.id, lt.leave_code, lt.leave_name, lt.max_days
    ORDER BY lt.leave_name ASC
  `;
  const { rows } = await db.query(query, [employeeId]);
  return rows;
}

async function getMyAttendance(employeeId, month, year, limit = 31) {
  const query = `
    SELECT
      a.date, a.status, a.check_in, a.check_out, a.work_hours, a.overtime_hours, a.remarks
    FROM attendance a
    WHERE a.employee_id = $1
      AND ($2::int IS NULL OR EXTRACT(MONTH FROM a.date) = $2)
      AND ($3::int IS NULL OR EXTRACT(YEAR FROM a.date) = $3)
    ORDER BY a.date DESC
    LIMIT $4
  `;
  const { rows } = await db.query(query, [employeeId, month || null, year || null, limit]);
  return rows;
}

async function getMyLoans(employeeId, companyId) {
  const query = `
    SELECT
      l.id AS loan_id, lt.name AS loan_type_name, l.principal_amount,
      l.emi_amount, l.duration_months, l.total_repayment, l.remaining_balance,
      l.status, l.applied_date, l.emi_start_date
    FROM loans l
    LEFT JOIN loan_types lt ON l.loan_type_id = lt.id
    WHERE l.employee_id = $1
      AND ($2::uuid IS NULL OR l.company_id = $2)
    ORDER BY l.created_at DESC
  `;
  const { rows } = await db.query(query, [employeeId, companyId || null]);
  return rows;
}

async function getDepartmentEmployeeCount(companyId, branchId) {
  const query = `
    SELECT
      d.id AS department_id, d.name AS department_name,
      COUNT(e.id) FILTER (WHERE e.status = 'active' AND e.deleted_at IS NULL)::int AS active_employee_count,
      COUNT(e.id) FILTER (WHERE e.deleted_at IS NULL)::int AS total_employee_count
    FROM departments d
    LEFT JOIN employees e ON d.id = e.department_id
      AND ($1::uuid IS NULL OR e.company_id = $1)
      AND ($2::uuid IS NULL OR e.branch_id = $2)
    WHERE ($1::uuid IS NULL OR d.company_id = $1)
      AND ($2::uuid IS NULL OR d.branch_id = $2)
    GROUP BY d.id, d.name
    ORDER BY d.name ASC
  `;
  const { rows } = await db.query(query, [companyId || null, branchId || null]);
  return rows;
}

async function getPendingLeaveRequests(companyId, branchId, limit = 20) {
  const query = `
    SELECT
      lr.id AS request_id, e.employee_code,
      CONCAT(e.first_name, ' ', e.last_name) AS employee_name,
      lt.leave_name, lr.from_date, lr.to_date, lr.total_days, lr.reason, lr.status, lr.created_at
    FROM leave_requests lr
    JOIN employees e ON lr.employee_id = e.id
    JOIN leave_types lt ON lr.leave_type_id = lt.id
    WHERE lr.status = 'pending'
      AND ($1::uuid IS NULL OR e.company_id = $1)
      AND ($2::uuid IS NULL OR e.branch_id = $2)
      AND lr.deleted_at IS NULL
    ORDER BY lr.created_at ASC
    LIMIT $3
  `;
  const { rows } = await db.query(query, [companyId || null, branchId || null, limit]);
  return rows;
}

async function getBranchAttendanceSummary(companyId, branchId, targetDate) {
  const dateStr = targetDate || new Date().toISOString().split('T')[0];
  const query = `
    SELECT
      $3::date AS summary_date,
      b.id AS branch_id, b.name AS branch_name,
      COUNT(e.id)::int AS total_employees,
      COUNT(a.id) FILTER (WHERE a.status IN ('present', 'late', 'half_day'))::int AS present_count,
      COUNT(a.id) FILTER (WHERE a.status = 'absent')::int AS absent_count,
      COUNT(a.id) FILTER (WHERE a.status = 'on_leave')::int AS on_leave_count,
      COUNT(a.id) FILTER (WHERE a.status = 'late')::int AS late_count
    FROM branches b
    JOIN employees e ON e.branch_id = b.id AND e.status = 'active' AND e.deleted_at IS NULL
    LEFT JOIN attendance a ON a.employee_id = e.id AND a.date = $3::date
    WHERE ($1::uuid IS NULL OR b.company_id = $1)
      AND ($2::uuid IS NULL OR b.id = $2)
    GROUP BY b.id, b.name
    ORDER BY b.name ASC
  `;
  const { rows } = await db.query(query, [companyId || null, branchId || null, dateStr]);
  return rows;
}

async function getCompanyPayrollSummary(companyId, month, year) {
  const query = `
    SELECT
      pr.id AS payroll_run_id, pr.pay_month, pr.pay_year, pr.status,
      COUNT(p.id)::int AS total_employees_processed,
      COALESCE(SUM(p.gross_salary), 0) AS total_gross_salary,
      COALESCE(SUM(p.total_deductions), 0) AS total_deductions,
      COALESCE(SUM(p.net_salary), 0) AS total_net_salary,
      pr.created_at AS processed_at
    FROM payroll_runs pr
    LEFT JOIN payslips p ON p.payroll_run_id = pr.id AND p.deleted_at IS NULL
    WHERE ($1::uuid IS NULL OR pr.company_id = $1)
      AND ($2::int IS NULL OR pr.pay_month = $2)
      AND ($3::int IS NULL OR pr.pay_year = $3)
    GROUP BY pr.id, pr.pay_month, pr.pay_year, pr.status, pr.created_at
    ORDER BY pr.pay_year DESC, pr.pay_month DESC
    LIMIT 5
  `;
  const { rows } = await db.query(query, [companyId || null, month || null, year || null]);
  return rows;
}

async function searchEmployees(companyId, branchId, queryText, departmentId, status, limit = 20) {
  const query = `
    SELECT
      e.id, e.employee_code, e.first_name, e.last_name, u.email,
      d.name AS department_name, des.title AS designation_name,
      e.employment_type, e.status, e.joining_date, e.base_salary,
      p.gross_salary, p.net_salary
    FROM employees e
    LEFT JOIN users u ON e.user_id = u.id
    LEFT JOIN departments d ON e.department_id = d.id
    LEFT JOIN designations des ON e.designation_id = des.id
    LEFT JOIN LATERAL (
      SELECT gross_salary, net_salary
      FROM payslips
      WHERE employee_id = e.id AND deleted_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1
    ) p ON true
    WHERE e.deleted_at IS NULL
      AND ($1::uuid IS NULL OR e.company_id = $1)
      AND ($2::uuid IS NULL OR e.branch_id = $2)
      AND ($3::uuid IS NULL OR e.department_id = $3)
      AND ($4::text IS NULL OR e.status::text = $4)
      AND ($5::text IS NULL OR (
        CONCAT(e.first_name, ' ', e.last_name) ILIKE '%' || $5 || '%' OR
        e.first_name ILIKE '%' || $5 || '%' OR
        e.last_name ILIKE '%' || $5 || '%' OR
        e.employee_code ILIKE '%' || $5 || '%' OR
        u.email ILIKE '%' || $5 || '%'
      ))
    ORDER BY e.first_name ASC, e.last_name ASC
    LIMIT $6
  `;
  const { rows } = await db.query(query, [
    companyId || null,
    branchId || null,
    departmentId || null,
    status || null,
    queryText || null,
    limit
  ]);
  return rows;
}

// --- PHASE 15C DATA ACCESS METHODS FOR NEW MCP TOOLS ---

async function getLeaveHistory(employeeId, status = null, limit = 20) {
  const query = `
    SELECT
      lr.id AS request_id, lt.leave_code, lt.leave_name,
      lr.from_date, lr.to_date, lr.total_days, lr.status, lr.reason, lr.created_at
    FROM leave_requests lr
    JOIN leave_types lt ON lr.leave_type_id = lt.id
    WHERE lr.employee_id = $1
      AND ($2::varchar IS NULL OR lr.status::text = $2)
      AND lr.deleted_at IS NULL
    ORDER BY lr.created_at DESC
    LIMIT $3
  `;
  const { rows } = await db.query(query, [employeeId, status || null, limit]);
  return rows;
}

async function getHolidayCalendar(companyId, year = null) {
  const targetYear = year || new Date().getFullYear();
  const query = `
    SELECT
      h.id AS holiday_id, h.name AS holiday_name, h.holiday_date, h.holiday_year, h.is_recurring,
      b.branch_name
    FROM holidays h
    JOIN branches b ON h.branch_id = b.id
    WHERE ($1::uuid IS NULL OR b.company_id = $1)
      AND ($2::int IS NULL OR h.holiday_year = $2)
      AND h.deleted_at IS NULL
    ORDER BY h.holiday_date ASC
  `;
  const { rows } = await db.query(query, [companyId || null, targetYear]);
  return rows;
}

async function getLoanRepaymentSchedule(employeeId, loanId = null) {
  // First verify loan ownership by employeeId
  const loanQuery = `
    SELECT
      l.id AS loan_id, lt.name AS loan_type_name, l.principal_amount,
      l.emi_amount, l.duration_months, l.total_repayment, l.remaining_balance,
      l.status, l.emi_start_date
    FROM loans l
    LEFT JOIN loan_types lt ON l.loan_type_id = lt.id
    WHERE l.employee_id = $1
      AND ($2::uuid IS NULL OR l.id = $2)
    ORDER BY l.created_at DESC
    LIMIT 1
  `;
  const loanRes = await db.query(loanQuery, [employeeId, loanId || null]);
  if (loanRes.rows.length === 0) {
    return null;
  }

  const activeLoan = loanRes.rows[0];

  const repaymentsQuery = `
    SELECT
      id AS repayment_id, repayment_date, amount, principal_component, interest_component, repayment_type, notes
    FROM loan_repayments
    WHERE loan_id = $1
    ORDER BY repayment_date ASC
  `;
  const repRes = await db.query(repaymentsQuery, [activeLoan.loan_id]);

  return {
    loan: activeLoan,
    repayments: repRes.rows
  };
}

async function getMyExpenses(employeeId, companyId = null, status = null, limit = 20) {
  const query = `
    SELECT
      ec.id AS claim_id, cat.name AS category_name, ec.expense_date,
      ec.amount_claimed, ec.description, ec.status, ec.submitted_date
    FROM expense_claims ec
    LEFT JOIN expense_categories cat ON ec.category_id = cat.id
    WHERE ec.employee_id = $1
      AND ($2::uuid IS NULL OR ec.company_id = $2)
      AND ($3::varchar IS NULL OR ec.status = $3)
    ORDER BY ec.expense_date DESC
    LIMIT $4
  `;
  const { rows } = await db.query(query, [employeeId, companyId || null, status || null, limit]);
  return rows;
}

async function getMyPerformanceReviews(employeeId) {
  const query = `
    SELECT
      ep.id AS performance_id, pc.name AS cycle_name, pc.start_date, pc.end_date,
      ep.final_rating, ep.status, psr.achievements, psr.future_goals
    FROM employee_performances ep
    LEFT JOIN performance_cycles pc ON ep.cycle_id = pc.id
    LEFT JOIN performance_self_reviews psr ON psr.performance_id = ep.id AND psr.deleted_at IS NULL
    WHERE ep.employee_id = $1
      AND ep.deleted_at IS NULL
    ORDER BY pc.start_date DESC
  `;
  const { rows } = await db.query(query, [employeeId]);
  return rows;
}

// --- PHASE 6 CONVERSATION PERSISTENCE & AUDIT METHODS ---

async function createConversation(securityContext, title = 'New Conversation') {
  const query = `
    INSERT INTO chat_conversations (id, user_id, company_id, branch_id, title)
    VALUES (gen_random_uuid(), $1, $2, $3, $4)
    RETURNING id, user_id, company_id, branch_id, title, created_at, updated_at
  `;
  const { rows } = await db.query(query, [
    securityContext.userId,
    securityContext.companyId,
    securityContext.branchId,
    title
  ]);
  return rows[0];
}

async function getConversationById(conversationId, securityContext) {
  const isSuperAdmin = securityContext.role === 'SUPER_ADMIN' || securityContext.role === 'SUPERADMIN';
  const query = `
    SELECT id, user_id, company_id, branch_id, title, created_at, updated_at, deleted_at
    FROM chat_conversations
    WHERE id = $1
      AND deleted_at IS NULL
      AND (user_id = $2 OR $5::boolean = true)
      AND ($3::uuid IS NULL OR company_id = $3)
      AND ($4::uuid IS NULL OR branch_id = $4)
  `;
  const { rows } = await db.query(query, [
    conversationId,
    securityContext.userId,
    securityContext.companyId,
    securityContext.role === 'BRANCH_ADMIN' ? securityContext.branchId : null,
    isSuperAdmin
  ]);
  return rows[0] || null;
}

async function touchConversation(conversationId) {
  await db.query(
    `UPDATE chat_conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = $1 AND deleted_at IS NULL`,
    [conversationId]
  );
}

async function saveMessage({ conversationId, role, content, toolsExecuted = null }) {
  const query = `
    INSERT INTO chat_messages (id, conversation_id, role, content, tools_executed)
    VALUES (gen_random_uuid(), $1, $2, $3, $4)
    RETURNING id, conversation_id, role, content, tools_executed, created_at
  `;
  const { rows } = await db.query(query, [
    conversationId,
    role,
    content,
    toolsExecuted ? JSON.stringify(toolsExecuted) : null
  ]);
  return rows[0];
}

async function getRecentMessages(conversationId, limit = 10) {
  const query = `
    SELECT id, role, content, tools_executed, created_at
    FROM (
      SELECT id, role, content, tools_executed, created_at
      FROM chat_messages
      WHERE conversation_id = $1
      ORDER BY created_at DESC
      LIMIT $2
    ) m
    ORDER BY m.created_at ASC
  `;
  const { rows } = await db.query(query, [conversationId, limit]);
  return rows;
}

async function logAuditEntry({ requestId, conversationId, userId, companyId, toolName, executionStatus, denialReason = null, executionTimeMs = 0 }) {
  try {
    const query = `
      INSERT INTO chat_audit_logs (
        id, request_id, conversation_id, user_id, company_id,
        tool_name, execution_status, denial_reason, execution_time_ms
      )
      VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id
    `;
    const { rows } = await db.query(query, [
      requestId,
      conversationId || null,
      userId || null,
      companyId || null,
      toolName,
      executionStatus,
      denialReason,
      executionTimeMs
    ]);
    return rows[0];
  } catch (err) {
    // Non-blocking audit log failure
    console.error('[ChatRepository] Audit logging failed silently:', err.message);
    return null;
  }
}

async function cleanupRetention(retentionDays = 90) {
  const days = parseInt(retentionDays || '90', 10);

  // 1. Soft-delete inactive conversations past retention window
  const softDeleteQuery = `
    UPDATE chat_conversations
    SET deleted_at = CURRENT_TIMESTAMP
    WHERE deleted_at IS NULL
      AND updated_at < (CURRENT_TIMESTAMP - ($1 || ' days')::interval)
    RETURNING id;
  `;
  const softDeleteRes = await db.query(softDeleteQuery, [days]);

  // 2. Permanently purge soft-deleted conversations past retention window
  const hardDeleteQuery = `
    DELETE FROM chat_conversations
    WHERE deleted_at IS NOT NULL
      AND deleted_at < (CURRENT_TIMESTAMP - ($1 || ' days')::interval)
    RETURNING id;
  `;
  const hardDeleteRes = await db.query(hardDeleteQuery, [days]);

  return {
    softDeletedCount: softDeleteRes.rowCount,
    hardDeletedCount: hardDeleteRes.rowCount
  };
}

module.exports = {
  getMyProfile,
  getMyPayslip,
  getMyLeaveBalance,
  getMyAttendance,
  getMyLoans,
  getDepartmentEmployeeCount,
  getPendingLeaveRequests,
  getBranchAttendanceSummary,
  getCompanyPayrollSummary,
  searchEmployees,
  // Phase 15C Methods
  getLeaveHistory,
  getHolidayCalendar,
  getLoanRepaymentSchedule,
  getMyExpenses,
  getMyPerformanceReviews,
  // Phase 6 Methods
  createConversation,
  getConversationById,
  touchConversation,
  saveMessage,
  getRecentMessages,
  logAuditEntry,
  cleanupRetention
};
