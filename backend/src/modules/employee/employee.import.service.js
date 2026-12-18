const xlsx = require('xlsx');
const bcrypt = require('bcrypt');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');

const MAX_ROWS = 1000;

const requiredColumns = [
  'Employee Code',
  'First Name',
  'Last Name',
  'Email',
  'Role',
  'Department Code',
  'Designation Code',
  'Hire Date',
  'Employment Type',
  'Salary Type',
  'Status'
];

exports.generateTemplate = () => {
  const wb = xlsx.utils.book_new();

  // Employee Data Sheet
  const wsData = [
    requiredColumns.concat(['Reporting Manager Code', 'Date of Birth', 'Gender', 'Contact Number', 'Joining Date']),
    ['EMP001', 'Rahul', 'Sharma', 'rahul@example.com', 'Employee', 'IT', 'SE', '2026-07-01', 'full_time', 'monthly', 'active', '', '1995-01-15', 'male', '9876543210', '2026-07-05']
  ];
  const ws = xlsx.utils.aoa_to_sheet(wsData);
  xlsx.utils.book_append_sheet(wb, ws, 'Employee Data');

  // Instructions Sheet
  const instructionsData = [
    ['Field', 'Type', 'Description'],
    ['Employee Code', 'Required', 'Unique identifier for the employee'],
    ['First Name', 'Required', 'Employee first name'],
    ['Last Name', 'Required', 'Employee last name'],
    ['Email', 'Required', 'Unique valid email address'],
    ['Role', 'Required', 'Role name (e.g. Employee, Admin, HR)'],
    ['Department Code', 'Required', 'Code of the department'],
    ['Designation Code', 'Required', 'Code of the designation'],
    ['Hire Date', 'Required', 'Format YYYY-MM-DD'],
    ['Employment Type', 'Required', 'Must be: full_time, part_time, contract, intern'],
    ['Salary Type', 'Required', 'Must be: hourly, monthly, annual'],
    ['Status', 'Required', 'Must be: active, on_leave, terminated'],
    ['Reporting Manager Code', 'Optional', 'Employee Code of the manager'],
    ['Date of Birth', 'Optional', 'Format YYYY-MM-DD'],
    ['Gender', 'Optional', 'Must be: male, female, other'],
    ['Contact Number', 'Optional', 'Phone number'],
    ['Joining Date', 'Optional', 'Format YYYY-MM-DD'],
    [],
    ['Note', '', 'Maximum 1000 employees per upload.']
  ];
  const wsInstructions = xlsx.utils.aoa_to_sheet(instructionsData);
  xlsx.utils.book_append_sheet(wb, wsInstructions, 'Instructions');

  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

exports.previewImport = async (fileBuffer, originalName, userId) => {
  let wb;
  try {
    wb = xlsx.read(fileBuffer, { type: 'buffer' });
  } catch (error) {
    throw new AppError('Invalid Excel file', 400);
  }

  if (wb.SheetNames.length === 0) {
    throw new AppError('Workbook contains no worksheets', 400);
  }

  const ws = wb.Sheets[wb.SheetNames[0]];
  const rawData = xlsx.utils.sheet_to_json(ws, { defval: '' });

  if (rawData.length === 0) {
    throw new AppError('Worksheet contains no data', 400);
  }

  if (rawData.length > MAX_ROWS) {
    throw new AppError(`Maximum ${MAX_ROWS} rows allowed per upload`, 400);
  }

  const headers = Object.keys(rawData[0] || {});
  const missingColumns = requiredColumns.filter(col => !headers.includes(col));
  if (missingColumns.length > 0) {
    throw new AppError(`Missing required columns: ${missingColumns.join(', ')}`, 400);
  }

  // Bulk Database Queries
  const client = await db.pool.connect();
  let dbRoles, dbDepartments, dbDesignations, dbEmployees, dbUsers;
  try {
    dbRoles = await client.query('SELECT id, name FROM roles');
    dbDepartments = await client.query('SELECT id, department_code FROM departments WHERE deleted_at IS NULL');
    dbDesignations = await client.query('SELECT id, designation_code, department_id FROM designations WHERE deleted_at IS NULL');
    dbEmployees = await client.query('SELECT id, employee_code FROM employees WHERE deleted_at IS NULL');
    dbUsers = await client.query('SELECT id, email FROM users WHERE deleted_at IS NULL');
  } finally {
    client.release();
  }

  const roleMap = new Map(dbRoles.rows.map(r => [r.name.toLowerCase().trim(), r.id]));
  const deptMap = new Map(dbDepartments.rows.map(d => [d.department_code.toLowerCase().trim(), d.id]));
  // Desig map: deptId_designationCode -> id
  const desigMap = new Map(dbDesignations.rows.map(d => [`${d.department_id}_${d.designation_code.toLowerCase().trim()}`, d.id]));
  const empCodeSet = new Set(dbEmployees.rows.map(e => e.employee_code.toLowerCase().trim()));
  const emailSet = new Set(dbUsers.rows.map(u => u.email.toLowerCase().trim()));
  const managerMap = new Map(dbEmployees.rows.map(e => [e.employee_code.toLowerCase().trim(), e.id]));

  const excelEmpCodes = new Set();
  const excelEmails = new Set();

  let validCount = 0;
  let invalidCount = 0;
  const processedRows = [];

  const isValidDate = (dateStr) => {
    if (!dateStr) return false;
    const d = new Date(dateStr);
    return d instanceof Date && !isNaN(d);
  };

  rawData.forEach((row, index) => {
    const rowNumber = index + 2;
    const errors = [];
    const normalized = {};

    const getVal = (col) => (row[col] ? String(row[col]).trim() : '');

    const empCode = getVal('Employee Code');
    const firstName = getVal('First Name');
    const lastName = getVal('Last Name');
    const email = getVal('Email');
    const role = getVal('Role');
    const deptCode = getVal('Department Code');
    const desigCode = getVal('Designation Code');
    const managerCode = getVal('Reporting Manager Code');
    const dob = getVal('Date of Birth');
    const gender = getVal('Gender');
    const contact = getVal('Contact Number');
    const hireDate = getVal('Hire Date');
    const joiningDate = getVal('Joining Date');
    const employmentType = getVal('Employment Type');
    const salaryType = getVal('Salary Type');
    const status = getVal('Status');

    if (!empCode) errors.push('Employee Code is required');
    if (!firstName) errors.push('First Name is required');
    if (!lastName) errors.push('Last Name is required');

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email) errors.push('Email is required');
    else if (!emailRegex.test(email)) errors.push('Invalid Email format');

    if (email) {
      const lowerEmail = email.toLowerCase().trim();
      if (emailSet.has(lowerEmail)) errors.push('Email already exists in system');
      else if (excelEmails.has(lowerEmail)) errors.push('Duplicate Email in Excel file');
      excelEmails.add(lowerEmail);
    }

    if (empCode) {
      const lowerCode = empCode.toLowerCase().trim();
      if (empCodeSet.has(lowerCode)) errors.push('Employee Code already exists in system');
      else if (excelEmpCodes.has(lowerCode)) errors.push('Duplicate Employee Code in Excel file');
      excelEmpCodes.add(lowerCode);
    }

    let resolvedDeptId = null;
    let resolvedDesigId = null;

    if (!role) errors.push('Role is required');
    else if (!roleMap.has(role.toLowerCase().trim())) errors.push(`Role '${role}' not found`);
    else normalized.roleId = roleMap.get(role.toLowerCase().trim());

    if (!deptCode) errors.push('Department Code is required');
    else {
      resolvedDeptId = deptMap.get(deptCode.toLowerCase().trim());
      if (!resolvedDeptId) errors.push(`Department '${deptCode}' not found`);
      else normalized.departmentId = resolvedDeptId;
    }

    if (!desigCode) errors.push('Designation Code is required');
    else if (resolvedDeptId) {
      resolvedDesigId = desigMap.get(`${resolvedDeptId}_${desigCode.toLowerCase().trim()}`);
      if (!resolvedDesigId) errors.push(`Designation '${desigCode}' not found for Department '${deptCode}'`);
      else normalized.designationId = resolvedDesigId;
    }

    if (managerCode) {
      if (!managerMap.has(managerCode.toLowerCase().trim()) && !excelEmpCodes.has(managerCode.toLowerCase().trim())) {
         // Also handle case where manager is in same excel but before it, wait, just check managerMap
         // For simplicity, we only resolve to existing employees or report error. If we want to allow managers in same excel, we need to defer resolution.
         // Let's resolve against DB only, as per usual standards, or check if it's in excelEmpCodes.
         errors.push(`Reporting Manager Code '${managerCode}' not found in system`);
      } else {
         normalized.managerCode = managerCode; 
         // We will resolve it during confirm using updated DB.
      }
    }

    if (!hireDate) errors.push('Hire Date is required');
    else if (!isValidDate(hireDate)) errors.push('Invalid Hire Date format');
    
    if (joiningDate && !isValidDate(joiningDate)) errors.push('Invalid Joining Date format');
    if (dob && !isValidDate(dob)) errors.push('Invalid Date of Birth format');

    if (gender && !['male', 'female', 'other'].includes(gender.toLowerCase())) {
      errors.push("Gender must be male, female, or other");
    }
    
    if (!['full_time', 'part_time', 'contract', 'intern'].includes(employmentType)) {
      errors.push("Employment Type must be full_time, part_time, contract, or intern");
    }
    
    if (!['hourly', 'monthly', 'annual'].includes(salaryType)) {
      errors.push("Salary Type must be hourly, monthly, or annual");
    }
    
    if (!['active', 'on_leave', 'terminated'].includes(status)) {
      errors.push("Status must be active, on_leave, or terminated");
    }

    normalized.employeeCode = empCode;
    normalized.firstName = firstName;
    normalized.lastName = lastName;
    normalized.email = email;
    normalized.hireDate = hireDate;
    normalized.joiningDate = joiningDate || null;
    normalized.dateOfBirth = dob || null;
    normalized.gender = gender ? gender.toLowerCase() : null;
    normalized.contactNumber = contact || null;
    normalized.employmentType = employmentType;
    normalized.salaryType = salaryType;
    normalized.status = status;

    const isValid = errors.length === 0;
    if (isValid) validCount++;
    else invalidCount++;

    processedRows.push({
      rowNumber,
      employeeCode: empCode,
      firstName,
      lastName,
      email,
      role,
      departmentCode: deptCode,
      designationCode: desigCode,
      valid: isValid,
      errors,
      normalized
    });
  });

  const dbClient = await db.pool.connect();
  let importSessionId;
  try {
    await dbClient.query('BEGIN');
    
    const sessionRes = await dbClient.query(`
      INSERT INTO employee_import_sessions 
      (uploaded_by, original_file_name, total_rows, valid_rows, invalid_rows, expires_at)
      VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '2 hours')
      RETURNING id
    `, [userId, originalName, processedRows.length, validCount, invalidCount]);
    
    importSessionId = sessionRes.rows[0].id;

    const rowInsertQuery = `
      INSERT INTO employee_import_rows 
      (import_session_id, row_number, normalized_data, is_valid, validation_errors)
      VALUES ($1, $2, $3, $4, $5)
    `;

    for (const row of processedRows) {
      await dbClient.query(rowInsertQuery, [
        importSessionId,
        row.rowNumber,
        row.normalized,
        row.valid,
        JSON.stringify(row.errors)
      ]);
    }

    await dbClient.query('COMMIT');
  } catch (error) {
    await dbClient.query('ROLLBACK');
    throw error;
  } finally {
    dbClient.release();
  }

  return {
    totalRows: processedRows.length,
    validRows: validCount,
    invalidRows: invalidCount,
    rows: processedRows.map(r => ({
      rowNumber: r.rowNumber,
      employeeCode: r.employeeCode,
      firstName: r.firstName,
      lastName: r.lastName,
      email: r.email,
      role: r.role,
      departmentCode: r.departmentCode,
      designationCode: r.designationCode,
      valid: r.valid,
      errors: r.errors
    })),
    importSessionId
  };
};

exports.confirmImport = async (importSessionId, userId) => {
  const client = await db.pool.connect();
  
  try {
    await client.query('BEGIN');

    // Lock session
    const sessionRes = await client.query(`
      SELECT * FROM employee_import_sessions 
      WHERE id = $1 FOR UPDATE
    `, [importSessionId]);

    if (sessionRes.rows.length === 0) {
      throw new AppError('Import session not found', 404);
    }

    const session = sessionRes.rows[0];

    // Authorization: only the user who uploaded or HR/Admin (handled in route middleware, but we can verify here if needed)
    // Wait, route restrictTo('Admin', 'HR') is applied in routes.

    if (session.status !== 'pending') {
      throw new AppError('Import session has already been processed', 400);
    }

    if (new Date() > new Date(session.expires_at)) {
      throw new AppError('Import session has expired', 400);
    }

    // Get valid rows
    const rowsRes = await client.query(`
      SELECT * FROM employee_import_rows 
      WHERE import_session_id = $1 AND is_valid = true
      ORDER BY row_number ASC
    `, [importSessionId]);

    const validRows = rowsRes.rows;

    if (validRows.length === 0) {
      throw new AppError('No valid rows to import', 400);
    }

    // Hash password once
    const temporaryPassword = 'Welcome@123';
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(temporaryPassword, salt);

    let importedCount = 0;
    let skippedCount = 0;

    for (const row of validRows) {
      const data = row.normalized_data;
      
      // Re-check constraints against current DB state to prevent conflicts between preview and confirm
      const emailCheck = await client.query('SELECT id FROM users WHERE lower(email) = $1 AND deleted_at IS NULL', [data.email.toLowerCase().trim()]);
      const empCodeCheck = await client.query('SELECT id FROM employees WHERE lower(employee_code) = $1 AND deleted_at IS NULL', [data.employeeCode.toLowerCase().trim()]);
      
      if (emailCheck.rows.length > 0 || empCodeCheck.rows.length > 0) {
        skippedCount++;
        continue; 
      }

      let reportingManagerId = null;
      if (data.managerCode) {
         const mgrCheck = await client.query('SELECT id FROM employees WHERE lower(employee_code) = $1 AND deleted_at IS NULL', [data.managerCode.toLowerCase().trim()]);
         if (mgrCheck.rows.length > 0) {
             reportingManagerId = mgrCheck.rows[0].id;
         }
      }

      // Insert User
      const userRes = await client.query(`
        INSERT INTO users (role_id, email, password_hash, first_name, last_name, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING id
      `, [data.roleId, data.email, passwordHash, data.firstName, data.lastName]);
      
      const newUserId = userRes.rows[0].id;

      // Insert Employee
      await client.query(`
        INSERT INTO employees (
          user_id, employee_code, department_id, designation_id, reporting_manager_id,
          first_name, last_name, date_of_birth, gender, contact_number,
          hire_date, joining_date, employment_type, salary_type, status,
          created_by, updated_by
        )
        VALUES (
          $1, $2, $3, $4, $5,
          $6, $7, $8, $9, $10,
          $11, $12, $13, $14, $15,
          $16, $16
        )
      `, [
        newUserId, data.employeeCode, data.departmentId, data.designationId, reportingManagerId,
        data.firstName, data.lastName, data.dateOfBirth, data.gender, data.contactNumber,
        data.hireDate, data.joiningDate, data.employmentType, data.salaryType, data.status,
        userId
      ]);

      importedCount++;
    }

    // Update session status
    await client.query(`
      UPDATE employee_import_sessions
      SET status = 'completed', confirmed_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `, [importSessionId]);

    await client.query('COMMIT');

    return {
      importSessionId,
      totalRows: session.total_rows,
      importedRows: importedCount,
      skippedRows: session.invalid_rows + skippedCount
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

exports.getImportErrors = async (importSessionId) => {
  const { rows } = await db.query(`
    SELECT r.row_number, r.normalized_data, r.validation_errors, s.original_file_name
    FROM employee_import_rows r
    JOIN employee_import_sessions s ON r.import_session_id = s.id
    WHERE r.import_session_id = $1 AND r.is_valid = false
    ORDER BY r.row_number ASC
  `, [importSessionId]);

  if (rows.length === 0) {
    throw new AppError('No errors found or session invalid', 404);
  }

  const wb = xlsx.utils.book_new();
  
  const headers = [
    'Row Number',
    'Employee Code',
    'First Name',
    'Last Name',
    'Email',
    'Errors'
  ];

  const wsData = [headers];

  rows.forEach(r => {
    const data = r.normalized_data || {};
    wsData.push([
      r.row_number,
      data.employeeCode || '',
      data.firstName || '',
      data.lastName || '',
      data.email || '',
      Array.isArray(r.validation_errors) ? r.validation_errors.join(', ') : ''
    ]);
  });

  const ws = xlsx.utils.aoa_to_sheet(wsData);
  xlsx.utils.book_append_sheet(wb, ws, 'Errors');

  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

exports.getImportHistory = async (query) => {
  const { page = 1, limit = 10, status } = query;
  const offset = (page - 1) * limit;

  const conditions = [];
  const values = [];
  let paramCount = 1;

  if (status) {
    conditions.push(`s.status = $${paramCount}`);
    values.push(status);
    paramCount++;
  }

  const whereClause = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';

  const countQuery = `SELECT COUNT(*) as total FROM employee_import_sessions s ${whereClause}`;
  const dataQuery = `
    SELECT s.*, u.email as uploaded_by_email 
    FROM employee_import_sessions s
    LEFT JOIN users u ON s.uploaded_by = u.id
    ${whereClause}
    ORDER BY s.created_at DESC
    LIMIT $${paramCount} OFFSET $${paramCount + 1}
  `;

  values.push(limit, offset);

  const [countResult, dataResult] = await Promise.all([
    db.query(countQuery, values.slice(0, paramCount - 1)),
    db.query(dataQuery, values)
  ]);

  const total = parseInt(countResult.rows[0].total, 10);
  
  return {
    history: dataResult.rows,
    pagination: {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
};
