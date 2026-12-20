const bcrypt = require('bcrypt');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const auditService = require('../audit/audit.service');
const { isBranchAdmin } = require('../../utils/roleUtils');

/**
 * Generates the next sequential Employee Code (e.g. EMP_A016, EMP004).
 * Exposed for frontend preview and internal creation.
 */
exports.generateNextEmployeeCode = async (companyIdOrCtx, client = db) => {
  const runner = client || db;
  // Query globally across all employees because employees_employee_code_key is a global unique constraint
  const codeResult = await runner.query(`
    SELECT employee_code
    FROM employees
    WHERE employee_code ~ '^EMP[0-9]+$'
    ORDER BY CAST(REGEXP_REPLACE(employee_code, '^[^0-9]+', '') AS INTEGER) DESC
    LIMIT 1
  `);

  let nextNum = 1;
  let padLen = 3;

  if (codeResult.rows.length > 0) {
    const lastCode = codeResult.rows[0].employee_code;
    const match = lastCode.match(/^EMP(\d+)$/i);
    if (match) {
      nextNum = parseInt(match[1], 10) + 1;
      padLen = Math.max(match[1].length, 3);
    }
  }

  // Ensure no collision with any existing employee_code
  while (true) {
    const candidate = `EMP${String(nextNum).padStart(padLen, '0')}`;
    const exists = await runner.query('SELECT 1 FROM employees WHERE employee_code = $1 LIMIT 1', [candidate]);
    if (exists.rows.length === 0) {
      return candidate;
    }
    nextNum++;
  }
};

/**
 * Creates a user and an employee record within a single database transaction.
 * @param {Object} data Employee and User data
 * @param {string} createdBy UUID of the user performing the creation
 * @param {Object} userCtx Context of requesting user (roleName, companyId, branchId)
 * @param {Object} req Express request object for auditing
 * @returns {Object} Created employee data
 */
exports.createEmployee = async (data, createdBy, userCtx, req) => {
  const {
    firstName,
    lastName,
    email,
    roleId,
    departmentId,
    designationId,
    reportingManagerId,
    dateOfBirth,
    gender,
    contactNumber,
    hireDate,
    joiningDate,
    employmentType = 'full_time',
    salaryType = 'monthly',
    baseSalary = 1,
    status = 'active',
    address,
    bankAccountNumber,
    bankIfsc,
    bankName,
    panNumber,
    aadhaarNumber,
    pfNumber,
    esiNumber
  } = data;

  // Supervisor (Branch Admin) created employees require Company Admin approval
  const effectiveStatus = isBranchAdmin(userCtx?.roleName) ? 'pending_approval' : status;

  const client = await db.pool.connect();

  try {
    await client.query('BEGIN');

    // 1) Resolve companyId and branchId
    let companyId = data.companyId || userCtx?.companyId || null;
    let branchId = data.branchId || userCtx?.branchId || null;

    // If still missing (e.g. Super Admin without explicit companyId/branchId), derive from selected department
    if ((!companyId || !branchId) && departmentId) {
      const deptRes = await client.query(
        'SELECT company_id, branch_id FROM departments WHERE id = $1 AND deleted_at IS NULL',
        [departmentId]
      );
      if (deptRes.rows.length > 0) {
        companyId = companyId || deptRes.rows[0].company_id;
        branchId = branchId || deptRes.rows[0].branch_id;
      }
    }

    // Verify company existence; if soft-deleted or missing, fallback to active company
    if (companyId) {
      const checkComp = await client.query('SELECT id FROM companies WHERE id = $1 AND deleted_at IS NULL', [companyId]);
      if (checkComp.rows.length === 0) {
        companyId = null;
      }
    }

    if (!companyId) {
      const activeComp = await client.query('SELECT id FROM companies WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1');
      if (activeComp.rows.length > 0) {
        companyId = activeComp.rows[0].id;
      } else {
        throw new AppError('companyId is required to create an employee', 400);
      }
    }

    // Verify branch existence; if soft-deleted or missing, fallback to active branch
    if (branchId) {
      const checkBranch = await client.query('SELECT id FROM branches WHERE id = $1 AND deleted_at IS NULL', [branchId]);
      if (checkBranch.rows.length === 0) {
        branchId = null;
      }
    }

    if (!branchId) {
      const activeBranch = await client.query('SELECT id FROM branches WHERE company_id = $1 AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 1', [companyId]);
      if (activeBranch.rows.length > 0) {
        branchId = activeBranch.rows[0].id;
      } else {
        const anyBranch = await client.query('SELECT id FROM branches WHERE deleted_at IS NULL ORDER BY created_at ASC LIMIT 1');
        if (anyBranch.rows.length > 0) {
          branchId = anyBranch.rows[0].id;
        } else {
          throw new AppError('branchId is required to create an employee', 400);
        }
      }
    }

    // 4) Validate Department existence (allow shared/global departments across companies)
    if (departmentId) {
      const deptRes = await client.query(
        'SELECT id, company_id FROM departments WHERE id = $1 AND deleted_at IS NULL',
        [departmentId]
      );
      if (deptRes.rows.length === 0) {
        throw new AppError('Invalid departmentId: Specified department does not exist', 400);
      }
    }

    // 5) Validate Designation existence (allow shared/global designations across companies)
    if (designationId) {
      const desigRes = await client.query(
        'SELECT id, company_id FROM designations WHERE id = $1 AND deleted_at IS NULL',
        [designationId]
      );
      if (desigRes.rows.length === 0) {
        throw new AppError('Invalid designationId: Specified designation does not exist', 400);
      }
    }

    // 6) Auto-generate next Employee Code using active transaction client
    let generatedEmployeeCode = await exports.generateNextEmployeeCode(companyId, client);

    // 7) Hash default temporary password
    const temporaryPassword = 'Welcome@123';
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(temporaryPassword, salt);

    // 8) Create or reuse the User record
    let userId;
    let existingEmpToReactivate = null;

    const existingUserRes = await client.query(
      'SELECT id, email, deleted_at FROM users WHERE lower(email) = lower($1) LIMIT 1',
      [email]
    );

    if (existingUserRes.rows.length > 0) {
      const existingUser = existingUserRes.rows[0];
      const empCheck = await client.query(
        'SELECT * FROM employees WHERE user_id = $1 ORDER BY deleted_at NULLS FIRST, created_at DESC LIMIT 1',
        [existingUser.id]
      );

      if (empCheck.rows.length > 0) {
        const existingEmp = empCheck.rows[0];
        const sameName =
          String(existingEmp.first_name || '').trim().toLowerCase() === String(firstName || '').trim().toLowerCase() &&
          String(existingEmp.last_name || '').trim().toLowerCase() === String(lastName || '').trim().toLowerCase();

        if (existingEmp.deleted_at !== null || sameName) {
          existingEmpToReactivate = existingEmp;
        }
      }

      // Reactivate/update user account
      await client.query(
        `UPDATE users
         SET role_id = COALESCE($1, role_id), first_name = $2, last_name = $3,
             company_id = $4, branch_id = $5, is_active = true, deleted_at = NULL, updated_at = CURRENT_TIMESTAMP
         WHERE id = $6`,
        [roleId, firstName, lastName, companyId, branchId, existingUser.id]
      );
      userId = existingUser.id;
    } else {
      const userInsertQuery = `
        INSERT INTO users (role_id, email, password_hash, first_name, last_name, company_id, branch_id, is_active, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING id
      `;
      const userValues = [roleId, email, passwordHash, firstName, lastName, companyId, branchId];
      const userResult = await client.query(userInsertQuery, userValues);
      userId = userResult.rows[0].id;
    }

    let employeeResult;

    if (existingEmpToReactivate) {
      const reactivateQuery = `
        UPDATE employees
        SET department_id = $1, designation_id = $2, reporting_manager_id = $3,
            company_id = $4, branch_id = $5,
            first_name = $6, last_name = $7, date_of_birth = $8, gender = $9, contact_number = $10,
            hire_date = $11, joining_date = $12, employment_type = $13, salary_type = $14, base_salary = $15, status = $16,
            address = $17, bank_account_number = $18, bank_ifsc = $19, bank_name = $20,
            pan_number = $21, aadhaar_number = $22, pf_number = $23, esi_number = $24,
            deleted_at = NULL, updated_by = $25, updated_at = CURRENT_TIMESTAMP
        WHERE id = $26
        RETURNING *
      `;
      employeeResult = await client.query(reactivateQuery, [
        departmentId || existingEmpToReactivate.department_id || null,
        designationId || existingEmpToReactivate.designation_id || null,
        reportingManagerId !== undefined ? reportingManagerId : existingEmpToReactivate.reporting_manager_id,
        companyId,
        branchId,
        firstName,
        lastName,
        dateOfBirth || existingEmpToReactivate.date_of_birth || null,
        gender || existingEmpToReactivate.gender || null,
        contactNumber || existingEmpToReactivate.contact_number || null,
        hireDate || existingEmpToReactivate.hire_date,
        joiningDate || hireDate || existingEmpToReactivate.joining_date || null,
        employmentType || existingEmpToReactivate.employment_type,
        salaryType || existingEmpToReactivate.salary_type,
        baseSalary || existingEmpToReactivate.base_salary || 1,
        status || 'active',
        address || existingEmpToReactivate.address || null,
        bankAccountNumber || existingEmpToReactivate.bank_account_number || null,
        bankIfsc || existingEmpToReactivate.bank_ifsc || null,
        bankName || existingEmpToReactivate.bank_name || null,
        panNumber || existingEmpToReactivate.pan_number || null,
        aadhaarNumber || existingEmpToReactivate.aadhaar_number || null,
        pfNumber || existingEmpToReactivate.pf_number || null,
        esiNumber || existingEmpToReactivate.esi_number || null,
        createdBy,
        existingEmpToReactivate.id
      ]);
    } else {
      // 9) Create the Employee record (with automatic retry on employee_code collision)
      const employeeInsertQuery = `
        INSERT INTO employees (
          user_id, employee_code, department_id, designation_id, reporting_manager_id,
          company_id, branch_id,
          first_name, last_name, date_of_birth, gender, contact_number,
          hire_date, joining_date, employment_type, salary_type, base_salary, status,
          address, bank_account_number, bank_ifsc, bank_name,
          pan_number, aadhaar_number, pf_number, esi_number,
          created_by, updated_by
        )
        VALUES (
          $1,  $2,  $3,  $4,  $5,
          $6,  $7,  $8,  $9,  $10,
          $11, $12, $13, $14, $15,
          $16, $17, $18, $19, $20,
          $21, $22, $23, $24, $25,
          $26, $27, $27
        )
        RETURNING *
      `;

      let attempts = 0;
      while (attempts < 5) {
        const employeeValues = [
          userId,                        // $1  user_id
          generatedEmployeeCode,         // $2  employee_code
          departmentId || null,          // $3  department_id
          designationId || null,         // $4  designation_id
          reportingManagerId || null,    // $5  reporting_manager_id
          companyId,                     // $6  company_id
          branchId,                      // $7  branch_id
          firstName,                     // $8  first_name
          lastName,                      // $9  last_name
          dateOfBirth || null,           // $10 date_of_birth
          gender || null,                // $11 gender
          contactNumber || null,         // $12 contact_number
          hireDate,                      // $13 hire_date
          joiningDate || hireDate || null, // $14 joining_date
          employmentType,                // $15 employment_type
          salaryType,                    // $16 salary_type
          baseSalary || 1,               // $17 base_salary
          effectiveStatus,               // $18 status
          address || null,               // $19 address
          bankAccountNumber || null,     // $20 bank_account_number
          bankIfsc || null,              // $21 bank_ifsc
          bankName || null,              // $22 bank_name
          panNumber || null,             // $23 pan_number
          aadhaarNumber || null,         // $24 aadhaar_number
          pfNumber || null,              // $25 pf_number
          esiNumber || null,             // $26 esi_number
          createdBy                      // $27 created_by / updated_by
        ];

        try {
          await client.query('SAVEPOINT emp_insert_sp');
          employeeResult = await client.query(employeeInsertQuery, employeeValues);
          await client.query('RELEASE SAVEPOINT emp_insert_sp');
          break;
        } catch (error) {
          await client.query('ROLLBACK TO SAVEPOINT emp_insert_sp');
          if (error.code === '23505' && error.constraint === 'employees_employee_code_key') {
            attempts++;
            const numMatch = generatedEmployeeCode.match(/(\d+)$/);
            const nextN = numMatch ? parseInt(numMatch[1], 10) + 1 : Date.now() % 10000;
            generatedEmployeeCode = `EMP${String(nextN).padStart(3, '0')}`;
            continue;
          }
          throw error;
        }
      }
    }

    await client.query('COMMIT');

    if (req && req.user) {
        auditService.logEvent(req.user, 'Employee Management', 'Create Employee', employeeResult.rows[0].employee_code, null, employeeResult.rows[0], 'Success', req);
    }

    return employeeResult.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Retrieves a paginated, filtered, sorted, and searched list of employees.
 */
exports.getAllEmployees = async (query, userCtx) => {
  const {
    page = 1,
    limit = 10,
    search,
    departmentId,
    status,
    employmentType,
    managerId,
    sortBy = 'created_at',
    sortOrder = 'desc'
  } = query;

  const offset = (page - 1) * limit;
  const values = [];
  let paramCount = 1;
  const conditions = ['e.deleted_at IS NULL'];

  // Tenant isolation
  if (userCtx && userCtx.roleName !== 'SUPER_ADMIN' && userCtx.companyId) {
    conditions.push(`e.company_id = $${paramCount}`);
    values.push(userCtx.companyId);
    paramCount++;
    if (isBranchAdmin(userCtx.roleName) && userCtx.id) {
      conditions.push(`e.created_by = $${paramCount}`);
      values.push(userCtx.id);
      paramCount++;
      conditions.push(`e.status = 'active'`);
    } else if (isBranchAdmin(userCtx.roleName) && userCtx.branchId) {
      conditions.push(`e.branch_id = $${paramCount}`);
      values.push(userCtx.branchId);
      paramCount++;
      conditions.push(`e.status = 'active'`);
    }
  } else if (query.companyId) {
    conditions.push(`e.company_id = $${paramCount}`);
    values.push(query.companyId);
    paramCount++;
  }

  // 1) Search
  if (search) {
    conditions.push(`(
      e.first_name ILIKE $${paramCount} OR
      e.last_name ILIKE $${paramCount} OR
      e.employee_code ILIKE $${paramCount} OR
      u.email ILIKE $${paramCount}
    )`);
    values.push(`%${search}%`);
    paramCount++;
  }

  // 2) Filters
  if (departmentId) {
    conditions.push(`e.department_id = $${paramCount}`);
    values.push(departmentId);
    paramCount++;
  }

  if (status) {
    conditions.push(`e.status = $${paramCount}`);
    values.push(status);
    paramCount++;
  }

  if (employmentType) {
    conditions.push(`e.employment_type = $${paramCount}`);
    values.push(employmentType);
    paramCount++;
  }

  if (managerId) {
    conditions.push(`e.reporting_manager_id = $${paramCount}`);
    values.push(managerId);
    paramCount++;
  }

  const whereClause = 'WHERE ' + conditions.join(' AND ');

  // 3) Sorting whitelist
  const allowedSortColumns = {
    first_name: 'e.first_name',
    last_name: 'e.last_name',
    employee_code: 'e.employee_code',
    created_at: 'e.created_at',
    hire_date: 'e.hire_date',
    email: 'u.email'
  };
  const orderByColumn = allowedSortColumns[sortBy] || 'e.created_at';
  const orderDirection = sortOrder.toLowerCase() === 'asc' ? 'ASC' : 'DESC';

  // Base Queries
  const countQuery = `
    SELECT COUNT(*) as total
    FROM employees e
    LEFT JOIN users u ON e.user_id = u.id
    ${whereClause}
  `;

  const dataQuery = `
    SELECT
      e.id, e.employee_code, e.first_name, e.last_name, e.date_of_birth, e.gender,
      e.contact_number, e.hire_date, e.joining_date, e.employment_type, e.salary_type,
      e.base_salary, e.status, e.created_at, e.updated_at,
      u.email,
      d.name as department_name, d.id as department_id,
      des.title as designation_name, des.id as designation_id,
      m.first_name as manager_first_name, m.last_name as manager_last_name
    FROM employees e
    LEFT JOIN users u ON e.user_id = u.id
    LEFT JOIN departments d ON e.department_id = d.id
    LEFT JOIN designations des ON e.designation_id = des.id
    LEFT JOIN employees m ON e.reporting_manager_id = m.id
    ${whereClause}
    ORDER BY ${orderByColumn} ${orderDirection}
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;

  const dataValues = [...values, limit, offset];

  // Execute in parallel
  const [countResult, dataResult] = await Promise.all([
    db.query(countQuery, values),
    db.query(dataQuery, dataValues)
  ]);

  const total = parseInt(countResult.rows[0].total, 10);
  const totalPages = Math.ceil(total / limit);

  return {
    employees: dataResult.rows,
    pagination: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total,
      totalPages
    }
  };
};

/**
 * Retrieves a single employee by ID.
 */
exports.getEmployeeById = async (id) => {
  const query = `
    SELECT
      e.*,
      u.email, u.role_id,
      r.name as role_name,
      d.name as department_name,
      des.title as designation_name,
      m.first_name as manager_first_name, m.last_name as manager_last_name
    FROM employees e
    LEFT JOIN users u ON e.user_id = u.id
    LEFT JOIN roles r ON u.role_id = r.id
    LEFT JOIN departments d ON e.department_id = d.id
    LEFT JOIN designations des ON e.designation_id = des.id
    LEFT JOIN employees m ON e.reporting_manager_id = m.id
    WHERE e.id = $1 AND e.deleted_at IS NULL
  `;

  const { rows } = await db.query(query, [id]);

  if (rows.length === 0) {
    throw new AppError('Employee not found', 404);
  }

  const emp = rows[0];
  return {
    ...emp,
    firstName: emp.first_name,
    lastName: emp.last_name,
    employeeCode: emp.employee_code,
    companyId: emp.company_id,
    branchId: emp.branch_id,
    departmentId: emp.department_id,
    designationId: emp.designation_id,
    roleId: emp.role_id,
    reportingManagerId: emp.reporting_manager_id,
    contactNumber: emp.contact_number,
    dateOfBirth: emp.date_of_birth,
    hireDate: emp.hire_date,
    joiningDate: emp.joining_date,
    employmentType: emp.employment_type,
    salaryType: emp.salary_type,
    baseSalary: emp.base_salary,
    bankAccountNumber: emp.bank_account_number,
    bankIfsc: emp.bank_ifsc,
    bankName: emp.bank_name,
    panNumber: emp.pan_number,
    aadhaarNumber: emp.aadhaar_number,
    pfNumber: emp.pf_number,
    esiNumber: emp.esi_number,
  };
};

/**
 * Updates an employee and optionally their associated user's email.
 */
exports.updateEmployee = async (id, data, updatedBy, req) => {
  const employee = await this.getEmployeeById(id);
  const client = await db.pool.connect();

  try {
    await client.query('BEGIN');

    // 1) Update User email, names, and role if provided
    if (data.email || data.firstName || data.lastName || data.roleId) {
      const email = data.email || employee.email;
      const firstName = data.firstName || employee.first_name;
      const lastName = data.lastName || employee.last_name;
      const roleId = data.roleId || employee.role_id;

      // Check if another user row already holds this email
      const otherUser = await client.query(
        'SELECT id, deleted_at FROM users WHERE lower(email) = lower($1) AND id != $2 LIMIT 1',
        [email, employee.user_id]
      );
      if (otherUser.rows.length > 0) {
        const conflictingUserId = otherUser.rows[0].id;
        // Free up the email if the other user is soft-deleted or has no active employee
        const activeEmp = await client.query(
          'SELECT id FROM employees WHERE user_id = $1 AND deleted_at IS NULL AND id != $2 LIMIT 1',
          [conflictingUserId, id]
        );
        if (otherUser.rows[0].deleted_at || activeEmp.rows.length === 0) {
          await client.query(
            'UPDATE users SET email = $1 WHERE id = $2',
            [`${email}.archived.${Date.now()}`, conflictingUserId]
          );
        } else {
          // Point this employee to the existing user account and update user details
          await client.query(
            'UPDATE users SET first_name = $1, last_name = $2, role_id = $3, updated_at = CURRENT_TIMESTAMP WHERE id = $4',
            [firstName, lastName, roleId, conflictingUserId]
          );
          await client.query('UPDATE employees SET user_id = $1 WHERE id = $2', [conflictingUserId, id]);
        }
      }

      if (otherUser.rows.length === 0 || otherUser.rows[0].deleted_at) {
        const userUpdateQuery = `
          UPDATE users
          SET email = $1, first_name = $2, last_name = $3, role_id = $4, updated_at = CURRENT_TIMESTAMP
          WHERE id = $5
        `;
        await client.query(userUpdateQuery, [email, firstName, lastName, roleId, employee.user_id]);
      }
    }

    // 2) Update Employee record dynamically
    const fieldsToUpdate = [
      'first_name', 'last_name', 'department_id', 'designation_id',
      'reporting_manager_id', 'date_of_birth', 'gender', 'contact_number',
      'hire_date', 'joining_date', 'employment_type', 'salary_type', 'base_salary', 'status',
      'address', 'bank_account_number', 'bank_ifsc', 'bank_name',
      'pan_number', 'aadhaar_number', 'pf_number', 'esi_number',
      'company_id', 'branch_id'
    ];

    const updates = [];
    const values = [];
    let paramCount = 1;

    fieldsToUpdate.forEach(field => {
      // Convert snake_case to camelCase for the payload keys
      const camelCaseField = field.replace(/_([a-z])/g, (g) => g[1].toUpperCase());
      if (data[camelCaseField] !== undefined) {
        updates.push(`${field} = $${paramCount}`);
        values.push(data[camelCaseField]);
        paramCount++;
      }
    });

    if (updates.length > 0) {
      updates.push(`updated_by = $${paramCount}`);
      values.push(updatedBy);
      paramCount++;

      updates.push(`updated_at = CURRENT_TIMESTAMP`);

      const employeeUpdateQuery = `
        UPDATE employees
        SET ${updates.join(', ')}
        WHERE id = $${paramCount}
        RETURNING *
      `;
      values.push(id);
      await client.query(employeeUpdateQuery, values);
    }

    await client.query('COMMIT');

    // Fetch and return the fully updated record
    const updatedRecord = await this.getEmployeeById(id);

    if (req && req.user) {
        auditService.logEvent(req.user, 'Employee Management', 'Update Employee', employee.employee_code, employee, updatedRecord, 'Success', req);
    }

    return updatedRecord;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

/**
 * Soft deletes an employee and sets their user account to inactive.
 */
exports.deleteEmployee = async (id, updatedBy, userCtx, req) => {
  const employee = await this.getEmployeeById(id);
  const client = await db.pool.connect();

  try {
    await client.query('BEGIN');

    // 1) Soft delete the employee
    const employeeDeleteQuery = `
      UPDATE employees
      SET deleted_at = CURRENT_TIMESTAMP, updated_by = $1, updated_at = CURRENT_TIMESTAMP
      WHERE id = $2
    `;
    await client.query(employeeDeleteQuery, [updatedBy, id]);

    // 2) Deactivate and soft delete the user
    const userDeleteQuery = `
      UPDATE users
      SET deleted_at = CURRENT_TIMESTAMP, is_active = false, updated_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `;
    await client.query(userDeleteQuery, [employee.user_id]);

    await client.query('COMMIT');

    if (req && req.user) {
        auditService.logEvent(req.user, 'Employee Management', 'Delete Employee', employee.employee_code, employee, null, 'Success', req);
    }

    return { id };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};


exports.approveEmployee = async (id, userCtx) => {
  const { rows } = await db.query(
    `UPDATE employees
     SET status = 'active', updated_by = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND deleted_at IS NULL
     RETURNING *`,
    [userCtx?.id || null, id]
  );
  if (rows.length === 0) {
    throw new AppError('Employee not found', 404);
  }
  return rows[0];
};

exports.rejectEmployee = async (id, userCtx) => {
  const { rows } = await db.query(
    `UPDATE employees
     SET status = 'rejected', deleted_at = CURRENT_TIMESTAMP, updated_by = $1, updated_at = CURRENT_TIMESTAMP
     WHERE id = $2 AND deleted_at IS NULL
     RETURNING *`,
    [userCtx?.id || null, id]
  );
  if (rows.length === 0) {
    throw new AppError('Employee not found', 404);
  }
  return rows[0];
};
