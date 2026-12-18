const db = require('../../config/database');

/**
 * Server-Side Entity Resolution Engine for Employee Identification & Tenant Protection.
 *
 * RESOLUTION PRIORITY:
 * 1. Exact employee_code match (e.g., 'EMP001')
 * 2. Exact email match (e.g., 'emp.a01@test.local')
 * 3. Exact UUID match
 * 4. Exact full name match (e.g., 'Aarav Sharma')
 * 5. Controlled fuzzy / partial name match within authorized SecurityContext tenant scope
 *
 * SECURITY RULES:
 * - Scoped strictly by securityContext.companyId and securityContext.branchId.
 * - Cross-tenant queries return NOT_FOUND to prevent data existence leakage.
 * - Sensitive identifiers (PAN, Aadhaar, salary, bank accounts) are NEVER returned.
 */

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FUZZY_MIN_QUERY_LENGTH = 2;
const MAX_CANDIDATE_LIMIT = 5;

/**
 * Resolves an employee entity given raw text and authorized SecurityContext
 *
 * @param {string} queryText Target search string (name, code, email, UUID)
 * @param {Object} securityContext Frozen backend security context
 * @returns {Promise<Object>} Resolution result object (RESOLVED | AMBIGUOUS | NOT_FOUND | INVALID)
 */
async function resolveEmployeeEntity(queryText, securityContext) {
  if (!queryText || typeof queryText !== 'string') {
    return { status: 'INVALID', reason: 'Query text is required' };
  }

  const cleanQuery = queryText.trim();
  if (cleanQuery.length < FUZZY_MIN_QUERY_LENGTH) {
    return { status: 'INVALID', reason: `Query text must be at least ${FUZZY_MIN_QUERY_LENGTH} characters` };
  }

  const role = securityContext?.role;
  const isSuperAdmin = role === 'SUPER_ADMIN' || role === 'SUPERADMIN';
  const companyId = isSuperAdmin ? null : securityContext.companyId;
  const branchId = role === 'BRANCH_ADMIN' ? securityContext.branchId : null;

  // Base SELECT clause for safe, sanitized employee fields
  const baseSelect = `
    SELECT
      e.id,
      e.employee_code,
      CONCAT(e.first_name, ' ', e.last_name) AS name,
      e.first_name,
      e.last_name,
      u.email,
      d.name AS department_name,
      des.title AS designation_name,
      e.status
    FROM employees e
    LEFT JOIN users u ON e.user_id = u.id
    LEFT JOIN departments d ON e.department_id = d.id
    LEFT JOIN designations des ON e.designation_id = des.id
    WHERE e.deleted_at IS NULL
      AND ($1::uuid IS NULL OR e.company_id = $1)
      AND ($2::uuid IS NULL OR e.branch_id = $2)
  `;

  // --- PRIORITY 1: Exact UUID Match ---
  if (UUID_REGEX.test(cleanQuery)) {
    const query = `${baseSelect} AND e.id = $3 LIMIT 1`;
    const { rows } = await db.query(query, [companyId, branchId, cleanQuery]);
    if (rows.length > 0) {
      return { status: 'RESOLVED', matchType: 'EXACT_UUID', employee: formatEmployeeRecord(rows[0]) };
    }
  }

  // --- PRIORITY 2: Exact Email Match ---
  if (EMAIL_REGEX.test(cleanQuery)) {
    const query = `${baseSelect} AND LOWER(u.email) = LOWER($3) LIMIT 1`;
    const { rows } = await db.query(query, [companyId, branchId, cleanQuery]);
    if (rows.length > 0) {
      return { status: 'RESOLVED', matchType: 'EXACT_EMAIL', employee: formatEmployeeRecord(rows[0]) };
    }
  }

  // --- PRIORITY 3: Exact Employee Code Match ---
  const codeQuery = `${baseSelect} AND LOWER(e.employee_code) = LOWER($3) LIMIT 1`;
  const codeRes = await db.query(codeQuery, [companyId, branchId, cleanQuery]);
  if (codeRes.rows.length > 0) {
    return { status: 'RESOLVED', matchType: 'EXACT_CODE', employee: formatEmployeeRecord(codeRes.rows[0]) };
  }

  // --- PRIORITY 4: Exact Full Name Match ---
  const fullNameQuery = `${baseSelect} AND LOWER(CONCAT(e.first_name, ' ', e.last_name)) = LOWER($3) LIMIT 5`;
  const fullNameRes = await db.query(fullNameQuery, [companyId, branchId, cleanQuery]);
  if (fullNameRes.rows.length === 1) {
    return { status: 'RESOLVED', matchType: 'EXACT_NAME', employee: formatEmployeeRecord(fullNameRes.rows[0]) };
  } else if (fullNameRes.rows.length > 1) {
    return {
      status: 'AMBIGUOUS',
      matchType: 'MULTIPLE_EXACT_NAMES',
      candidateCount: fullNameRes.rows.length,
      candidates: fullNameRes.rows.map(formatEmployeeRecord)
    };
  }

  // --- PRIORITY 5: Controlled Fuzzy / Partial Name Match ---
  const fuzzyQuery = `
    ${baseSelect}
    AND (
      LOWER(e.first_name) LIKE '%' || LOWER($3) || '%' OR
      LOWER(e.last_name) LIKE '%' || LOWER($3) || '%' OR
      LOWER(e.employee_code) LIKE '%' || LOWER($3) || '%'
    )
    ORDER BY
      CASE WHEN LOWER(e.first_name) = LOWER($3) THEN 1
           WHEN LOWER(e.last_name) = LOWER($3) THEN 2
           WHEN LOWER(e.first_name) LIKE LOWER($3) || '%' THEN 3
           ELSE 4 END,
      e.first_name ASC
    LIMIT $4
  `;
  const fuzzyRes = await db.query(fuzzyQuery, [companyId, branchId, cleanQuery, MAX_CANDIDATE_LIMIT]);

  if (fuzzyRes.rows.length === 1) {
    return { status: 'RESOLVED', matchType: 'FUZZY_NAME', employee: formatEmployeeRecord(fuzzyRes.rows[0]) };
  } else if (fuzzyRes.rows.length > 1) {
    return {
      status: 'AMBIGUOUS',
      matchType: 'FUZZY_MULTIPLE',
      candidateCount: fuzzyRes.rows.length,
      candidates: fuzzyRes.rows.map(formatEmployeeRecord)
    };
  }

  return { status: 'NOT_FOUND', reason: `No employee matching "${cleanQuery}" was found within your authorized scope` };
}

/**
 * Formats clean, safe employee record for resolution output without secret leakage
 */
function formatEmployeeRecord(row) {
  return {
    id: row.id,
    employeeCode: row.employee_code,
    name: row.name,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    department: row.department_name || 'Unassigned',
    designation: row.designation_name || 'Unassigned',
    status: row.status
  };
}

module.exports = {
  resolveEmployeeEntity,
  FUZZY_MIN_QUERY_LENGTH,
  MAX_CANDIDATE_LIMIT
};
