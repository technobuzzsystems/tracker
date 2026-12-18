const xlsx = require('xlsx');
const db = require('../../config/database');
const AppError = require('../../utils/AppError');
const { normalizeAttendanceDate, normalizeTimeString } = require('./attendance.import.service');
const MAX_ROWS = 5000; // Biometric logs can have many more rows than daily attendance

const requiredColumns = [
  'Employee Code',
  'Punch Date',
  'Punch Time',
  'Punch Type'
];
const optionalColumns = ['Device ID'];

exports.generateBiometricTemplate = () => {
  const wb = xlsx.utils.book_new();

  // Data Sheet
  const wsData = [
    requiredColumns.concat(optionalColumns),
    ['EMP001', '2026-07-01', '09:00:15', 'IN', 'BIO_FRONT_DOOR'],
    ['EMP001', '2026-07-01', '13:00:00', 'OUT', 'BIO_FRONT_DOOR'],
    ['EMP001', '2026-07-01', '14:00:00', 'IN', 'BIO_FRONT_DOOR'],
    ['EMP001', '2026-07-01', '18:15:30', 'OUT', 'BIO_FRONT_DOOR']
  ];
  const ws = xlsx.utils.aoa_to_sheet(wsData);
  xlsx.utils.book_append_sheet(wb, ws, 'Punch Logs');

  // Instructions Sheet
  const instructionsData = [
    ['Field', 'Type', 'Description'],
    ['Employee Code', 'Required', 'Unique identifier for the employee'],
    ['Punch Date', 'Required', 'Format YYYY-MM-DD or DD-MM-YYYY'],
    ['Punch Time', 'Required', 'Format HH:MM:SS (24-hour)'],
    ['Punch Type', 'Required', 'Must be exactly IN or OUT'],
    ['Device ID', 'Optional', 'Identifier of the biometric device'],
    [],
    ['Note', '', `Maximum ${MAX_ROWS} records per upload.`]
  ];
  const wsInstructions = xlsx.utils.aoa_to_sheet(instructionsData);
  xlsx.utils.book_append_sheet(wb, wsInstructions, 'Instructions');

  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

exports.previewBiometricImport = async (fileBuffer, originalName, userId) => {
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

  // Fetch active employees
  let dbEmployees;
  try {
    dbEmployees = await db.query(`
      SELECT id, employee_code, first_name, last_name 
      FROM employees 
      WHERE deleted_at IS NULL AND status != 'terminated'
    `);
  } catch (err) {
    throw new AppError('Failed to fetch employees from database', 500);
  }
  
  const empCodeMap = new Map(dbEmployees.rows.map(e => [
    e.employee_code.toLowerCase().trim(), 
    { id: e.id, name: `${e.first_name} ${e.last_name}` }
  ]));

  const processedRows = [];

  rawData.forEach((row, index) => {
    const rowNumber = index + 2;
    const errors = [];
    const normalized = {};

    const getVal = (col) => (row[col] !== undefined && row[col] !== null ? String(row[col]).trim() : '');

    const empCode = getVal('Employee Code');
    const punchDateVal = row['Punch Date'];
    const punchTimeVal = row['Punch Time'];
    const punchTypeRaw = getVal('Punch Type').toUpperCase();
    const deviceId = getVal('Device ID');

    // Skip completely empty rows
    if (!empCode && punchDateVal === undefined && punchTimeVal === undefined && !punchTypeRaw && !deviceId) {
        return;
    }

    // Employee Code validation
    if (!empCode) errors.push('Employee Code is required');
    let resolvedEmployeeId = null;
    let employeeName = null;
    if (empCode) {
      const lowerCode = empCode.toLowerCase().trim();
      if (!empCodeMap.has(lowerCode)) {
        errors.push(`Employee Code ${empCode} not found`);
      } else {
        const empData = empCodeMap.get(lowerCode);
        resolvedEmployeeId = empData.id;
        employeeName = empData.name;
        normalized.employeeId = resolvedEmployeeId;
      }
    }

    // Date validation
    const normalizedDate = normalizeAttendanceDate(punchDateVal);
    if (!normalizedDate) {
      errors.push('Punch Date must be in YYYY-MM-DD or DD-MM-YYYY format');
    } else {
      normalized.punchDate = normalizedDate;
    }

    // Time validation
    if (punchTimeVal === undefined || punchTimeVal === null || String(punchTimeVal).trim() === '') {
      normalized.punchTime = ''; // Intentionally blank
    } else {
      const normalizedTime = normalizeTimeString(punchTimeVal);
      if (!normalizedTime) {
        errors.push('Punch Time must be in HH:MM or HH:MM:SS format');
      } else {
        normalized.punchTime = normalizedTime;
      }
    }

    // Type validation
    if (!punchTypeRaw) {
      errors.push('Punch Type is required');
    } else if (punchTypeRaw !== 'IN' && punchTypeRaw !== 'OUT') {
      errors.push('Punch Type must be IN or OUT');
    } else {
      normalized.punchType = punchTypeRaw;
    }

    normalized.employeeCode = empCode;
    normalized.deviceId = deviceId || null;

    processedRows.push({
      rowNumber,
      employeeCode: empCode,
      employeeName,
      punchDate: normalized.punchDate || '',
      punchTime: normalized.punchTime || '',
      punchType: normalized.punchType || '',
      deviceId: normalized.deviceId || '',
      errors,
      normalized
    });
  });

  let validCount = 0;
  let invalidCount = 0;
  processedRows.forEach(r => {
    r.valid = r.errors.length === 0;
    if (r.valid) validCount++;
    else invalidCount++;
  });

  const dbClient = await db.pool.connect();
  let importSessionId;
  try {
    await dbClient.query('BEGIN');
    
    const sessionRes = await dbClient.query(`
      INSERT INTO biometric_import_sessions 
      (uploaded_by, original_file_name, total_punches, valid_punches, invalid_punches, expires_at)
      VALUES ($1, $2, $3, $4, $5, NOW() + INTERVAL '2 hours')
      RETURNING id
    `, [userId, originalName, processedRows.length, validCount, invalidCount]);
    
    importSessionId = sessionRes.rows[0].id;

    const rowInsertQuery = `
      INSERT INTO biometric_import_rows 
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
      employeeName: r.employeeName,
      punchDate: r.punchDate,
      punchTime: r.punchTime,
      punchType: r.punchType,
      deviceId: r.deviceId,
      valid: r.valid,
      errors: r.errors
    })),
    importSessionId
  };
};

exports.confirmBiometricImport = async (importSessionId, userId) => {
  const client = await db.pool.connect();
  
  try {
    await client.query('BEGIN');

    const sessionRes = await client.query(`
      SELECT * FROM biometric_import_sessions 
      WHERE id = $1 FOR UPDATE
    `, [importSessionId]);

    if (sessionRes.rows.length === 0) {
      throw new AppError('Import session not found', 404);
    }

    const session = sessionRes.rows[0];

    if (session.status !== 'pending') {
      throw new AppError('Import session has already been processed', 400);
    }

    if (new Date() > new Date(session.expires_at)) {
      throw new AppError('Import session has expired', 400);
    }

    const rowsRes = await client.query(`
      SELECT * FROM biometric_import_rows 
      WHERE import_session_id = $1 AND is_valid = true
      ORDER BY row_number ASC
    `, [importSessionId]);

    const validRows = rowsRes.rows;

    if (validRows.length === 0) {
      throw new AppError('No valid rows to import', 400);
    }

    let importedCount = 0;

    const insertQuery = `
      INSERT INTO biometric_punch_logs (
        employee_id, employee_code, punch_date, punch_time, punch_type, device_id, source, import_session_id, created_by
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
    `;

    for (const row of validRows) {
      const data = row.normalized_data;
      await client.query(insertQuery, [
        data.employeeId, data.employeeCode, data.punchDate, data.punchTime || null, data.punchType, data.deviceId || null, 'excel_import', importSessionId, userId
      ]);
      importedCount++;
    }

    await client.query(`
      UPDATE biometric_import_sessions
      SET status = 'completed', confirmed_at = CURRENT_TIMESTAMP
      WHERE id = $1
    `, [importSessionId]);

    await client.query('COMMIT');

    return {
      importSessionId,
      totalRows: session.total_punches,
      importedRows: importedCount,
      failedRows: session.invalid_punches
    };

  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

exports.getBiometricImportErrors = async (importSessionId) => {
  const { rows } = await db.query(`
    SELECT r.row_number, r.normalized_data, r.validation_errors, s.original_file_name
    FROM biometric_import_rows r
    JOIN biometric_import_sessions s ON r.import_session_id = s.id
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
    'Punch Date',
    'Punch Time',
    'Punch Type',
    'Errors'
  ];

  const wsData = [headers];

  rows.forEach(r => {
    const data = r.normalized_data || {};
    wsData.push([
      r.row_number,
      data.employeeCode || '',
      data.punchDate || '',
      data.punchTime || '',
      data.punchType || '',
      Array.isArray(r.validation_errors) ? r.validation_errors.join(', ') : ''
    ]);
  });

  const ws = xlsx.utils.aoa_to_sheet(wsData);
  xlsx.utils.book_append_sheet(wb, ws, 'Errors');

  return xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });
};

exports.getBiometricImportHistory = async (query) => {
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

  const countQuery = `SELECT COUNT(*) as total FROM biometric_import_sessions s ${whereClause}`;
  const dataQuery = `
    SELECT s.*, u.email as uploaded_by_email 
    FROM biometric_import_sessions s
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
